import { ApiWriteError } from '@sheppakai/shared/api-write';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const { requireApiKey, recordApiWrite, logger } = vi.hoisted(() => ({
	requireApiKey: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
	recordApiWrite: vi.fn<(entry: unknown) => Promise<void>>(),
	logger: { error: vi.fn<(...args: unknown[]) => void>() }
}));
vi.mock('./require-api-key', () => ({ requireApiKey }));
vi.mock('./audit-log', () => ({ recordApiWrite }));
vi.mock('#lib/server/logger.js', () => ({ logger }));

import { refuse, type SavedResult } from '../write-result';
import { writeRoute } from './write-route';

const write = vi.fn<(context: unknown) => SavedResult | Promise<SavedResult>>();
const record = vi.fn<(userId: string, saved: { id: string }) => unknown>();
const options = { scope: 'accounts:write', failure: 'Failed to save the thing', write } as const;
const route = writeRoute({
	...options,
	body: z.object({ name: z.string('name is required') }),
	status: 201,
	record
});

async function send(body: string, handler = route) {
	const url = new URL('https://invest.example.com/api/v1/things/x');
	const request = new Request(url, { method: 'POST', body });
	const response = await handler({ request, url, params: { id: 'x' } });
	return { status: response.status, body: await response.json() };
}

const audited = (statusCode: number) => ({
	apiKeyId: 'k1',
	userId: 'user-a',
	method: 'POST',
	path: '/api/v1/things/x',
	action: 'accounts:write',
	statusCode
});

beforeEach(() => {
	vi.resetAllMocks();
	requireApiKey.mockResolvedValue({ ok: true, apiKeyId: 'k1', userId: 'user-a' });
});

describe('writeRoute', () => {
	it('answers the saved record, and audits it', async () => {
		write.mockResolvedValue({ ok: true, id: 'new' });
		record.mockResolvedValue({ id: 'new', name: 'A' });

		expect(await send('{"name":"A"}')).toEqual({
			status: 201,
			body: { data: { id: 'new', name: 'A' } }
		});
		expect(record).toHaveBeenCalledWith('user-a', { ok: true, id: 'new' });
		expect(requireApiKey).toHaveBeenCalledWith(expect.any(Request), 'accounts:write');
		expect(write).toHaveBeenCalledWith({ userId: 'user-a', id: 'x', body: { name: 'A' } });
		expect(recordApiWrite).toHaveBeenCalledExactlyOnceWith(audited(201));
	});

	it('answers the id alone, needing no body, when the route has neither', async () => {
		write.mockReturnValue({ ok: true, id: 'x' });

		expect(await send('', writeRoute(options))).toEqual({
			status: 200,
			body: { data: { id: 'x' } }
		});
	});

	it('still answers and audits success when the saved record can’t be read back', async () => {
		write.mockReturnValue({ ok: true, id: 'new' });
		record.mockRejectedValue(new Error('secret detail'));

		expect(await send('{"name":"A"}')).toEqual({ status: 201, body: { data: { id: 'new' } } });
		expect(recordApiWrite).toHaveBeenCalledExactlyOnceWith(audited(201));
		expect(logger.error).toHaveBeenCalledOnce();
	});

	it('answers 401 before reading the body', async () => {
		requireApiKey.mockResolvedValue({
			ok: false,
			status: 401,
			code: 'invalid_api_key',
			message: 'No.'
		});

		expect(await send('nope')).toEqual({
			status: 401,
			body: { error: { code: 'invalid_api_key', message: 'No.' } }
		});
		expect(write).not.toHaveBeenCalled();
	});

	it.each([
		['nope', 'invalid_json'],
		['{}', 'validation_failed']
	])('answers 400 for the body %s', async (body, code) => {
		expect(await send(body)).toMatchObject({ status: 400, body: { error: { code } } });
		expect(write).not.toHaveBeenCalled();
	});

	it.each([
		[refuse(404, 'Gone.'), { code: 'not_found', message: 'Gone.' }],
		[
			refuse(409, 'Too low.', 'below_zero'),
			{ code: 'conflict', message: 'Too low.', reason: 'below_zero' }
		]
	])('answers and audits a refusal: %o', async (refusal, error) => {
		write.mockReturnValue(refusal);

		expect(await send('{"name":"A"}')).toEqual({ status: refusal.status, body: { error } });
		expect(recordApiWrite).toHaveBeenCalledExactlyOnceWith(audited(refusal.status));
		expect(logger.error).not.toHaveBeenCalled();
	});

	it('answers a thrown ApiWriteError as itself', async () => {
		write.mockRejectedValue(new ApiWriteError('validation_failed', 'Bad.', 400));

		expect(await send('{"name":"A"}')).toMatchObject({
			status: 400,
			body: { error: { code: 'validation_failed', message: 'Bad.' } }
		});
	});

	it('logs and audits a throw, and answers 500 without the raw error', async () => {
		write.mockRejectedValue(new Error('secret detail'));

		expect(await send('{"name":"A"}')).toEqual({
			status: 500,
			body: { error: { code: 'internal_error', message: 'Failed to save the thing.' } }
		});
		expect(recordApiWrite).toHaveBeenCalledExactlyOnceWith(audited(500));
		expect(logger.error).toHaveBeenCalledOnce();
	});
});
