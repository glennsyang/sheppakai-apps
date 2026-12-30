import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	createApiKey: vi.fn<(ctx: unknown) => Promise<{ id: string; key: string }>>(),
	listAllWithOwner: vi.fn<() => Promise<unknown[]>>(),
	deleteById: vi.fn<(id: string) => Promise<boolean>>(),
	listApiAuditEntries: vi.fn<() => Promise<unknown[]>>(),
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

vi.mock('$app/env/private', () => ({ ADMIN_USER_IDS: '' }));
vi.mock('#lib/server/auth/index.js', () => ({
	auth: { api: { createApiKey: mocks.createApiKey } }
}));
vi.mock('#lib/server/api/api-key-store.js', () => ({
	apiKeyStore: { listAllWithOwner: mocks.listAllWithOwner, deleteById: mocks.deleteById }
}));
vi.mock('#lib/server/api/audit-log.js', () => ({
	listApiAuditEntries: mocks.listApiAuditEntries
}));
vi.mock('#lib/server/logger.js', () => ({ logger: mocks.logger }));

import { isHttpError, isRedirect } from '@sveltejs/kit';

import * as admin from '../../routes/(app)/admin/+page.server';
import * as apiKeys from '../../routes/(app)/admin/api-keys/+page.server';
import * as apiLogs from '../../routes/(app)/admin/api-logs/+page.server';

const ADMIN = { id: 'admin-1', role: 'admin' };
const PLAIN = { id: 'user-1', role: 'user' };

function loadEvent(user: unknown, path: string) {
	const url = new URL(`https://mealplanner.example.com${path}`);
	return {
		locals: { user },
		request: new Request(url),
		url,
		route: { id: `/(app)${path}` }
	} as never;
}

async function rejection(run: () => unknown) {
	try {
		await run();
	} catch (error) {
		return error;
	}
	return null;
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.createApiKey.mockResolvedValue({ id: 'k1', key: 'plaintext' });
	mocks.listAllWithOwner.mockResolvedValue([]);
	mocks.deleteById.mockResolvedValue(true);
	mocks.listApiAuditEntries.mockResolvedValue([]);
});

describe('admin api-keys page', () => {
	it("lists every user's keys with a create form", async () => {
		mocks.listAllWithOwner.mockResolvedValue([{ id: 'k1' }, { id: 'k2' }]);
		const result = (await apiKeys.load(loadEvent(ADMIN, '/admin/api-keys'))) as {
			apiKeys: unknown[];
			createForm: { id: string };
		};
		expect(result.apiKeys).toHaveLength(2);
		expect(result.createForm.id).toBe('createApiKey');
	});

	it('rejects a non-admin before reading keys', async () => {
		const error = await rejection(() => apiKeys.load(loadEvent(PLAIN, '/admin/api-keys')));
		expect(isHttpError(error) && error.status).toBe(403);
		expect(mocks.listAllWithOwner).not.toHaveBeenCalled();
	});

	const post = (
		action: 'createApiKey' | 'revokeApiKey',
		fields: Record<string, string>,
		user: unknown
	) =>
		apiKeys.actions[action]({
			request: new Request(`https://mealplanner.example.com/admin/api-keys?/${action}`, {
				method: 'POST',
				body: new URLSearchParams(fields)
			}),
			locals: { user }
		} as never);

	it("creates a never-expiring key with one of this app's scopes, and rejects another app's", async () => {
		await post('createApiKey', { name: 'Assistant', scopes: 'pantry:read' }, ADMIN);
		await post('createApiKey', { name: 'Assistant', scopes: 'tasks:read' }, ADMIN);

		expect(mocks.createApiKey).toHaveBeenCalledExactlyOnceWith({
			body: {
				name: 'Assistant',
				userId: 'admin-1',
				permissions: { pantry: ['read'] },
				expiresIn: undefined
			}
		});
	});

	it('revokes a key for an admin', async () => {
		await post('revokeApiKey', { id: 'k1' }, ADMIN);

		expect(mocks.deleteById).toHaveBeenCalledWith('k1');
	});

	it('refuses to create or revoke a key for a non-admin', async () => {
		const fields = { id: 'k1', name: 'Assistant', scopes: 'pantry:read' };

		expect(await post('createApiKey', fields, PLAIN)).toMatchObject({ status: 403 });
		expect(await post('revokeApiKey', fields, PLAIN)).toMatchObject({ status: 403 });
		expect(mocks.createApiKey).not.toHaveBeenCalled();
		expect(mocks.deleteById).not.toHaveBeenCalled();
	});
});

describe('admin api-logs page', () => {
	it('loads the audit entries for an admin', async () => {
		mocks.listApiAuditEntries.mockResolvedValue([{ id: 'a1' }]);
		expect(await apiLogs.load(loadEvent(ADMIN, '/admin/api-logs'))).toEqual({
			entries: [{ id: 'a1' }]
		});
	});

	it('rejects a non-admin before reading the log', async () => {
		const error = await rejection(() => apiLogs.load(loadEvent(PLAIN, '/admin/api-logs')));
		expect(isHttpError(error) && error.status).toBe(403);
		expect(mocks.listApiAuditEntries).not.toHaveBeenCalled();
	});
});

describe('/admin', () => {
	it('sends an admin to the Users page and refuses anyone else', async () => {
		const redirected = await rejection(() => admin.load(loadEvent(ADMIN, '/admin')));
		expect(isRedirect(redirected) && redirected.location).toBe('/admin/users');

		const refused = await rejection(() => admin.load(loadEvent(PLAIN, '/admin')));
		expect(isHttpError(refused) && refused.status).toBe(403);
	});
});
