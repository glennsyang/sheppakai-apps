import { error, isHttpError } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';

import { createApiLogsLoad } from './api-logs-load';

const event = { locals: {} as App.Locals };

function setup() {
	const deps = {
		assertAdmin: vi.fn<(locals: App.Locals) => unknown>(),
		listApiAuditEntries: vi.fn<() => Promise<never[]>>(async () => []),
		logger: { error: vi.fn<(message: string, error?: unknown) => void>() }
	};
	return { ...deps, load: createApiLogsLoad(deps) };
}

describe('createApiLogsLoad', () => {
	it('refuses a non-admin before reading the log', async () => {
		const { assertAdmin, listApiAuditEntries, load } = setup();
		assertAdmin.mockImplementation(() => {
			throw error(403, 'Forbidden');
		});

		const refusal = await load(event).catch((err: unknown) => err);

		expect(isHttpError(refusal, 403)).toBe(true);
		expect(listApiAuditEntries).not.toHaveBeenCalled();
	});

	it('returns the entries', async () => {
		const { load } = setup();

		await expect(load(event)).resolves.toEqual({ entries: [] });
	});

	it('logs a failed read and returns a loadError', async () => {
		const { listApiAuditEntries, logger, load } = setup();
		const failure = new Error('db down');
		listApiAuditEntries.mockRejectedValue(failure);

		await expect(load(event)).resolves.toEqual({
			entries: [],
			loadError: 'Failed to load API logs. Please try refreshing the page.'
		});
		expect(logger.error).toHaveBeenCalledWith('Failed to load API audit log', failure);
	});
});
