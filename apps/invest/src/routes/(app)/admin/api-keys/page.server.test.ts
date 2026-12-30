import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	createApiKey: vi.fn<(ctx: unknown) => Promise<{ id: string; key: string }>>(),
	listAllWithOwner: vi.fn<() => Promise<unknown[]>>(),
	deleteById: vi.fn<(keyId: string) => Promise<boolean>>()
}));

vi.mock('$app/env/private', () => ({ ADMIN_USER_IDS: '' }));

vi.mock('#lib/server/auth.js', () => ({ auth: { api: { createApiKey: mocks.createApiKey } } }));

vi.mock('#lib/server/api/api-key-store.js', () => ({
	apiKeyStore: { listAllWithOwner: mocks.listAllWithOwner, deleteById: mocks.deleteById }
}));

vi.mock('#lib/server/logger.js', () => ({
	logger: { error: vi.fn<() => void>(), info: vi.fn<() => void>() }
}));

import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { actions, load } from './+page.server';

const admin = { user: { id: 'admin-1', role: 'admin' } } as App.Locals;
const nonAdmin = { user: { id: 'u-1', role: 'user' } } as App.Locals;

// Sentry's Vite plugin wraps `load` and reads `event.request`/`url`/`route`.
function loadEvent(locals: App.Locals) {
	const url = new URL('https://invest.example.com/admin/api-keys');
	return {
		locals,
		request: new Request(url),
		url,
		route: { id: '/(app)/admin/api-keys' }
	} as never;
}

const post = (
	action: 'createApiKey' | 'revokeApiKey',
	fields: Record<string, string>,
	locals: App.Locals
) => runAction(actions[action], actionEvent('/admin/api-keys', action, fields, { locals }));

describe('admin api-keys page', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.createApiKey.mockResolvedValue({ id: 'k1', key: 'plaintext' });
		mocks.listAllWithOwner.mockResolvedValue([]);
		mocks.deleteById.mockResolvedValue(true);
	});

	it('lists the keys in the store', async () => {
		mocks.listAllWithOwner.mockResolvedValue([{ id: 'k1' }, { id: 'k2' }]);

		expect(await load(loadEvent(admin))).toMatchObject({ apiKeys: [{ id: 'k1' }, { id: 'k2' }] });
	});

	it('refuses a non-admin before reading any keys', async () => {
		await expect(load(loadEvent(nonAdmin))).rejects.toMatchObject({ status: 403 });
		expect(mocks.listAllWithOwner).not.toHaveBeenCalled();
	});

	it("creates a never-expiring key with one of this app's scopes", async () => {
		await post('createApiKey', { name: 'Assistant', scopes: 'portfolio:read' }, admin);

		expect(mocks.createApiKey).toHaveBeenCalledWith({
			body: {
				name: 'Assistant',
				userId: 'admin-1',
				permissions: { portfolio: ['read'] },
				expiresIn: undefined
			}
		});
	});

	it("rejects another app's scope", async () => {
		const result = await post('createApiKey', { name: 'Assistant', scopes: 'tasks:read' }, admin);

		expect(result).toMatchObject({ status: 400 });
		expect(mocks.createApiKey).not.toHaveBeenCalled();
	});

	it('revokes a key from the store', async () => {
		await post('revokeApiKey', { id: 'k1' }, admin);

		expect(mocks.deleteById).toHaveBeenCalledWith('k1');
	});

	it('refuses to create or revoke a key for a non-admin', async () => {
		const fields = { id: 'k1', name: 'Assistant', scopes: 'portfolio:read' };

		expect(await post('createApiKey', fields, nonAdmin)).toMatchObject({ status: 403 });
		expect(await post('revokeApiKey', fields, nonAdmin)).toMatchObject({ status: 403 });
		expect(mocks.createApiKey).not.toHaveBeenCalled();
		expect(mocks.deleteById).not.toHaveBeenCalled();
	});
});
