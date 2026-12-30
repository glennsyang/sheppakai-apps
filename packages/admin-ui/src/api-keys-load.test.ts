import { createApiKeySchema, type ApiKeyWithOwner } from '@sheppakai/shared/api-key-admin';
import { error, isHttpError } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';

import { createApiKeysLoad } from './api-keys-load';

const event = { locals: {} as App.Locals };

function setup() {
	const deps = {
		assertAdmin: vi.fn<(locals: App.Locals) => unknown>(),
		store: { listAllWithOwner: vi.fn<() => Promise<ApiKeyWithOwner[]>>(async () => []) },
		createSchema: createApiKeySchema(['tasks:read'], { defaultExpiresInDays: 90 }),
		logger: { error: vi.fn<(message: string, error?: unknown) => void>() }
	};
	return { ...deps, load: createApiKeysLoad(deps) };
}

describe('createApiKeysLoad', () => {
	it('refuses a non-admin before reading any keys', async () => {
		const { assertAdmin, store, load } = setup();
		assertAdmin.mockImplementation(() => {
			throw error(403, 'Forbidden');
		});

		const refusal = await load(event).catch((err: unknown) => err);

		expect(isHttpError(refusal, 403)).toBe(true);
		expect(store.listAllWithOwner).not.toHaveBeenCalled();
	});

	it("returns the keys, and a create form with the app's default expiry", async () => {
		const { load } = setup();

		await expect(load(event)).resolves.toMatchObject({
			apiKeys: [],
			createForm: { id: 'createApiKey', data: { name: '', scopes: [], expiresInDays: 90 } }
		});
	});

	it('logs a failed read and returns a loadError with a usable form', async () => {
		const { store, logger, load } = setup();
		const failure = new Error('db down');
		store.listAllWithOwner.mockRejectedValue(failure);

		await expect(load(event)).resolves.toMatchObject({
			apiKeys: [],
			loadError: 'Failed to load API keys. Please try refreshing the page.',
			createForm: { id: 'createApiKey' }
		});
		expect(logger.error).toHaveBeenCalledWith('Failed to load API keys', failure);
	});
});
