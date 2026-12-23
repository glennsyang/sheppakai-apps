import { AiNoOutputError } from './ai-provider';
import { type ClaudeRequest, parseClaudeJson, sendToClaude } from './claude-messages';
import { isRecord } from './guards';

export { AiNoOutputError };

export type ResearchRequest = {
	apiKey: string | undefined;
	model: string;
	system: string;
	prompt: string;
	/**
	 * Every object needs `additionalProperties: false`. Include a field for each source's bare URL:
	 * models later than Claude 5.5 attach no citations to JSON answers, so `sourceUrls` is matched
	 * from those strings.
	 */
	schema: object;
	/** Covers the whole run, searches included. */
	timeoutMs: number;
};

export type ResearchResult = {
	/** Unvalidated. */
	json: unknown;
	/** Only pages its searches really returned, so never a made-up URL. */
	sourceUrls: string[];
};

const WEB_SEARCH_TOOL = {
	type: 'web_search_20260318',
	name: 'web_search',
	max_uses: 5,
	// Searches run from code execution (the default) don't count against max_uses across a pause.
	allowed_callers: ['direct']
};

const MAX_CONTINUATIONS = 3;

/**
 * Throws a `SyntaxError` for malformed JSON, an `AiNoOutputError` for no text, and an `Error` for
 * transport and provider failures.
 */
export async function research({
	apiKey,
	model,
	system,
	prompt,
	schema,
	timeoutMs
}: ResearchRequest): Promise<ResearchResult> {
	const messages: ClaudeRequest['messages'] = [
		{ role: 'user', content: [{ type: 'text', text: prompt }] }
	];
	const request = {
		apiKey,
		model,
		maxTokens: 16_000,
		effort: 'medium' as const,
		system,
		schema,
		tools: [WEB_SEARCH_TOOL],
		signal: AbortSignal.timeout(timeoutMs)
	};

	let reply = await sendToClaude({ ...request, messages });
	const content = [...reply.content];
	// Claude can pause a long search turn; sending its partial reply back resumes it.
	for (let i = 0; reply.stopReason === 'pause_turn' && i < MAX_CONTINUATIONS; i++) {
		messages.push({ role: 'assistant', content: reply.content });
		reply = await sendToClaude({ ...request, messages });
		content.push(...reply.content);
	}

	const json = parseClaudeJson(reply);
	return { json, sourceUrls: citedUrls(content, json) };
}

function citedUrls(content: unknown[], json: unknown): string[] {
	const inAnswer = new Set(stringsIn(json));
	const urls = content.filter(isRecord).flatMap((block) => {
		if (block.type === 'text') return urlsOf(block.citations);
		if (block.type === 'web_search_tool_result') {
			return urlsOf(block.content).filter((url) => inAnswer.has(url));
		}
		return [];
	});
	return [...new Set(urls)];
}

/** A failed search's content is an error object, not a list. */
function urlsOf(items: unknown): string[] {
	if (!Array.isArray(items)) return [];
	return (items as unknown[])
		.filter(isRecord)
		.map((item) => item.url)
		.filter((url) => typeof url === 'string');
}

function stringsIn(value: unknown): string[] {
	if (typeof value === 'string') return [value];
	if (typeof value !== 'object' || value === null) return [];
	return Object.values(value).flatMap(stringsIn);
}
