import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AiNoOutputError, research, type ResearchRequest } from './ai-research';

const schema = { type: 'object', properties: { summary: { type: 'string' } } };

function request(overrides: Partial<ResearchRequest> = {}): ResearchRequest {
	return {
		apiKey: 'test-key',
		model: 'test-model',
		system: 'Be an analyst.',
		prompt: 'Should I buy ZEA?',
		schema,
		timeoutMs: 120_000,
		...overrides
	};
}

function searchResults(...urls: string[]) {
	return {
		type: 'web_search_tool_result',
		tool_use_id: 'srvtoolu_1',
		content: urls.map((url) => ({ type: 'web_search_result', url, title: 'A page' }))
	};
}

function text(value: unknown, citedUrls: string[] = []) {
	return {
		type: 'text',
		text: typeof value === 'string' ? value : JSON.stringify(value),
		citations: citedUrls.map((url) => ({ type: 'web_search_result_location', url }))
	};
}

function claudeResponse(content: object[], stopReason = 'end_turn') {
	return Response.json({ stop_reason: stopReason, content });
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
	vi.unstubAllGlobals();
});

function sentRequest(call = 0) {
	const [url, init] = fetchMock.mock.calls[call];
	return {
		url: url as string,
		headers: init?.headers as Record<string, string>,
		body: JSON.parse(init?.body as string)
	};
}

describe('research', () => {
	it('sends the prompts, model, output schema and a web search tool limited to 5 searches', async () => {
		fetchMock.mockResolvedValue(claudeResponse([text({ summary: 'Wait.' })]));

		await research(request());

		const { url, headers, body } = sentRequest();
		expect(url).toBe('https://api.anthropic.com/v1/messages');
		expect(headers['x-api-key']).toBe('test-key');
		expect(headers['anthropic-version']).toBe('2026-10-21');
		expect(body.model).toBe('test-model');
		expect(body.system).toBe('Be an analyst.');
		expect(body.messages).toEqual([
			{ role: 'user', content: [{ type: 'text', text: 'Should I buy ZEA?' }] }
		]);
		expect(body.output_config.format).toEqual({ type: 'json_schema', schema });
		expect(body.tools).toHaveLength(1);
		expect(body.tools[0]).toMatchObject({ name: 'web_search', max_uses: 5 });
		expect(body.tools[0]).not.toHaveProperty('allowed_domains');
	});

	it('returns the parsed JSON and only the search results its answer cites, once each', async () => {
		const answer = {
			summary: 'Wait.',
			sources: [
				{ title: 'Cited', url: 'https://a.example/1' },
				{ title: 'Cited again', url: 'https://a.example/1' },
				{ title: 'Never searched', url: 'https://made-up.example' }
			]
		};
		fetchMock.mockResolvedValue(
			claudeResponse([
				text('Let me search.'),
				searchResults('https://a.example/1', 'https://b.example/unused'),
				text(answer)
			])
		);

		expect(await research(request())).toEqual({
			json: answer,
			sourceUrls: ['https://a.example/1']
		});
	});

	it("includes the URLs of Claude's own citations", async () => {
		fetchMock.mockResolvedValue(
			claudeResponse([
				searchResults('https://a.example/1'),
				text({ summary: 'Wait.' }, ['https://a.example/1'])
			])
		);

		expect((await research(request())).sourceUrls).toEqual(['https://a.example/1']);
	});

	it('answers without sources when a search fails', async () => {
		const failedSearch = {
			type: 'web_search_tool_result',
			content: { type: 'web_search_tool_result_error', error_code: 'unavailable' }
		};
		fetchMock.mockResolvedValue(claudeResponse([failedSearch, text({ summary: 'Unsure.' })]));

		expect(await research(request())).toEqual({ json: { summary: 'Unsure.' }, sourceUrls: [] });
	});

	it('continues a paused turn and keeps the sources found before the pause', async () => {
		const answer = { sources: ['https://a.example/1'] };
		const paused = [searchResults('https://a.example/1')];
		fetchMock
			.mockResolvedValueOnce(claudeResponse(paused, 'pause_turn'))
			.mockResolvedValueOnce(claudeResponse([text(answer)]));

		expect(await research(request())).toEqual({
			json: answer,
			sourceUrls: ['https://a.example/1']
		});

		const { body } = sentRequest(1);
		expect(body.messages).toEqual([
			...sentRequest(0).body.messages,
			{ role: 'assistant', content: paused }
		]);
		expect(body.tools).toEqual(sentRequest(0).body.tools);
	});

	it('gives up on a turn that keeps pausing', async () => {
		fetchMock.mockImplementation(async () => claudeResponse([], 'pause_turn'));
		await expect(research(request())).rejects.toThrow('pause_turn');
		expect(fetchMock.mock.calls.length).toBeLessThan(10);
	});

	it('throws a SyntaxError on malformed JSON', async () => {
		fetchMock.mockResolvedValue(claudeResponse([text('{not json')]));
		await expect(research(request())).rejects.toBeInstanceOf(SyntaxError);
	});

	it('throws a plain Error on a non-200 response', async () => {
		fetchMock.mockResolvedValue(new Response('overloaded', { status: 529 }));
		const err = await research(request()).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(Error);
		expect(err).not.toBeInstanceOf(SyntaxError);
		expect(err).not.toBeInstanceOf(AiNoOutputError);
		expect((err as Error).message).toContain('status 529');
	});

	it('throws a plain Error, not a SyntaxError, when the response body is not JSON', async () => {
		fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>'));
		const err = await research(request()).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(Error);
		expect(err).not.toBeInstanceOf(SyntaxError);
	});

	it('throws when the request never reaches Claude', async () => {
		fetchMock.mockRejectedValue(new TypeError('fetch failed'));
		await expect(research(request())).rejects.toThrow('fetch failed');
	});

	it('throws when Claude stops before finishing its answer', async () => {
		fetchMock.mockResolvedValue(claudeResponse([text({ summary: 'Wa' })], 'max_tokens'));
		await expect(research(request())).rejects.toThrow('max_tokens');
	});

	it('throws AiNoOutputError when the reply has no text', async () => {
		fetchMock.mockResolvedValue(claudeResponse([searchResults('https://a.example/1')]));
		const err = await research(request()).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(AiNoOutputError);
		expect((err as AiNoOutputError).provider).toBe('claude');
	});

	it("aborts the request after the caller's timeout", async () => {
		fetchMock.mockImplementation(
			(_url, init) =>
				new Promise((_resolve, reject) => {
					init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
				})
		);
		await expect(research(request({ timeoutMs: 10 }))).rejects.toMatchObject({
			name: 'TimeoutError'
		});
	});

	it('refuses to call without an API key', async () => {
		await expect(research(request({ apiKey: undefined }))).rejects.toThrow('ANTHROPIC_API_KEY');
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
