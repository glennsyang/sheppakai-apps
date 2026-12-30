import { isHttpError, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	createApiKey: vi.fn<(ctx: unknown) => Promise<{ id: string; key: string }>>(),
	getDb: vi.fn<() => unknown>(),
	listUsers: vi.fn<() => Promise<unknown>>()
}));

vi.mock('#lib/server/db/index.js', () => ({ getDb: mocks.getDb }));

// Importing the real module boots better-auth. The guard is the real `assertAdmin`.
vi.mock('#lib/server/auth.js', () => ({
	auth: { api: { createApiKey: mocks.createApiKey, listUsers: mocks.listUsers } },
	allowedEmails: new Set<string>()
}));

import { load as adminLoad } from './+page.server';
import { actions as apiKeysActions, load as apiKeysLoad } from './api-keys/+page.server';
import { load as apiLogsLoad } from './api-logs/+page.server';
import {
	actions as archivedMembersActions,
	load as archivedMembersLoad
} from './archived-members/+page.server';
import { load as usersLoad } from './users/+page.server';

const ADMIN = { id: 'admin-a', role: 'admin' };
const NON_ADMIN = { id: 'user-a', role: 'user' };

const loads = {
	index: adminLoad,
	users: usersLoad,
	'archived-members': archivedMembersLoad,
	'api-keys': apiKeysLoad,
	'api-logs': apiLogsLoad
};

function event(user: unknown, path = '/admin') {
	const url = new URL(path, 'https://synapse.example.com');
	return { locals: { user }, url, request: new Request(url), route: { id: null } } as never;
}

async function rejection(promise: unknown): Promise<unknown> {
	try {
		await promise;
	} catch (error) {
		return error;
	}
	return undefined;
}

beforeEach(() => {
	vi.resetAllMocks();
});

describe.each(Object.entries(loads))('admin %s load', (_name, load) => {
	it('refuses a non-admin before touching data', async () => {
		const error = await rejection(load(event(NON_ADMIN)));

		expect(isHttpError(error, 403)).toBe(true);
		expect(mocks.getDb).not.toHaveBeenCalled();
		expect(mocks.listUsers).not.toHaveBeenCalled();
	});

	it('sends a signed-out visitor to sign-in', async () => {
		const error = await rejection(load(event(null)));

		expect(isRedirect(error) && error.location).toBe('/sign-in');
		expect(mocks.getDb).not.toHaveBeenCalled();
	});
});

describe('createApiKey', () => {
	const create = (scopes: string) =>
		apiKeysActions.createApiKey({
			locals: { user: ADMIN },
			request: new Request('https://synapse.example.com/admin/api-keys', {
				method: 'POST',
				body: new URLSearchParams({ name: 'Assistant', scopes })
			})
		} as never);

	it('gives a key with no expiry entered 90 days', async () => {
		mocks.createApiKey.mockResolvedValue({ id: 'k1', key: 'plaintext' });

		await create('tasks:read');

		expect(mocks.createApiKey).toHaveBeenCalledWith({
			body: {
				name: 'Assistant',
				userId: 'admin-a',
				permissions: { tasks: ['read'] },
				expiresIn: 90 * 24 * 60 * 60
			}
		});
	});

	it("rejects another app's scope", async () => {
		expect(await create('transactions:read')).toMatchObject({ status: 400 });
		expect(mocks.createApiKey).not.toHaveBeenCalled();
	});
});

describe('/admin', () => {
	it.each([
		['/admin', '/admin/users'],
		['/admin?tab=users', '/admin/users'],
		['/admin?tab=archived-persons', '/admin/archived-members'],
		['/admin?tab=api-keys', '/admin/api-keys'],
		['/admin?tab=api-logs', '/admin/api-logs'],
		['/admin?tab=https://evil.example.com', '/admin/users']
	])('redirects %s to %s', async (from, to) => {
		const error = await rejection(adminLoad(event(ADMIN, from)));

		expect(isRedirect(error) && error.location).toBe(to);
	});
});

it.each([
	['unarchivePerson', archivedMembersActions.unarchivePerson],
	['createApiKey', apiKeysActions.createApiKey],
	['revokeApiKey', apiKeysActions.revokeApiKey]
])('the %s action refuses a non-admin', async (_name, action) => {
	const request = new Request('https://synapse.example.com/admin', {
		method: 'POST',
		body: new URLSearchParams()
	});

	const result = await action({ locals: { user: NON_ADMIN }, request } as never);

	expect(result).toMatchObject({ status: 403 });
	expect(mocks.getDb).not.toHaveBeenCalled();
});
