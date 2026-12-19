import { ApiWriteError } from '@sheppakai/shared/api-write';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const { requireApiKey, logger } = vi.hoisted(() => ({
	requireApiKey: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
	logger: { error: vi.fn<(...args: unknown[]) => void>() }
}));
vi.mock('./require-api-key', () => ({ requireApiKey }));
vi.mock('#lib/server/logger.js', () => ({ logger }));

import { readRoute } from './read-route';

const read = vi.fn<(context: unknown) => unknown>();
const route = readRoute({
	scope: 'accounts:read',
	query: z.object({ limit: z.coerce.number().max(5, 'Too many').default(1) }),
	failure: 'Failed to load things',
	notFound: 'Thing not found.',
	read
});

async function get(search = '', params = {}) {
	const url = new URL(`https://invest.example.com/api/v1/things${search}`);
	const response = await route({ request: new Request(url), url, params });
	return { status: response.status, body: await response.json() };
}

beforeEach(() => {
	vi.resetAllMocks();
	requireApiKey.mockResolvedValue({ ok: true, apiKeyId: 'k1', userId: 'user-a' });
});

describe('readRoute', () => {
	it('answers what read returns for the key owner', async () => {
		read.mockReturnValue(['a']);

		expect(await get('?limit=2', { id: 'x' })).toEqual({ status: 200, body: { data: ['a'] } });
		expect(requireApiKey).toHaveBeenCalledWith(expect.any(Request), 'accounts:read');
		expect(read).toHaveBeenCalledWith({ userId: 'user-a', id: 'x', query: { limit: 2 } });
	});

	it.each([
		[401, 'invalid_api_key'],
		[429, 'rate_limited']
	])('answers %i %s before reading anything', async (status, code) => {
		requireApiKey.mockResolvedValue({ ok: false, status, code, message: 'No.' });

		expect(await get('?limit=99')).toEqual({ status, body: { error: { code, message: 'No.' } } });
		expect(read).not.toHaveBeenCalled();
	});

	it('answers 400 for an invalid query', async () => {
		expect(await get('?limit=99')).toEqual({
			status: 400,
			body: { error: { code: 'validation_failed', message: 'Too many' } }
		});
		expect(read).not.toHaveBeenCalled();
	});

	it('answers 404 when read finds nothing', async () => {
		read.mockReturnValue(undefined);

		expect(await get()).toEqual({
			status: 404,
			body: { error: { code: 'not_found', message: 'Thing not found.' } }
		});
	});

	it('answers a thrown ApiWriteError as itself', async () => {
		read.mockRejectedValue(new ApiWriteError('rate_limited', 'Used up.', 429, 'provider_limit'));

		expect(await get()).toEqual({
			status: 429,
			body: { error: { code: 'rate_limited', message: 'Used up.', reason: 'provider_limit' } }
		});
		expect(logger.error).not.toHaveBeenCalled();
	});

	it('logs a throw and answers 500 without the raw error', async () => {
		read.mockRejectedValue(new Error('secret detail'));

		expect(await get()).toEqual({
			status: 500,
			body: { error: { code: 'internal_error', message: 'Failed to load things.' } }
		});
		expect(logger.error).toHaveBeenCalledOnce();
	});
});
