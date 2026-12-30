import { isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	api: {
		listUsers: vi.fn<() => Promise<unknown>>(),
		getUser: vi.fn<() => Promise<unknown>>(),
		banUser: vi.fn<() => Promise<unknown>>(),
		createUser: vi.fn<() => Promise<unknown>>(),
		setUserPassword: vi.fn<(ctx: unknown) => Promise<unknown>>(),
		revokeUserSessions: vi.fn<(ctx: unknown) => Promise<unknown>>()
	},
	deleteMany: vi.fn<() => Promise<number>>(async () => 0),
	sendPasswordChangedEmail: vi.fn<(payload: unknown) => Promise<void>>(),
	findMany: vi.fn<() => Promise<unknown[]>>(),
	disableForUser: vi.fn<(userId: string) => Promise<number>>(),
	sendWelcome: vi.fn<(user: unknown) => Promise<void>>()
}));

vi.mock('$app/env/private', () => ({
	ADMIN_USER_IDS: 'env-admin',
	FLY_APP_NAME: 'mealplanner-test'
}));
vi.mock('#lib/server/auth/index.js', () => ({
	auth: {
		api: mocks.api,
		$context: Promise.resolve({
			adapter: { findMany: mocks.findMany, deleteMany: mocks.deleteMany }
		})
	},
	allowedEmails: new Set(['listed@example.com'])
}));
vi.mock('#lib/server/api/api-key-store.js', () => ({
	apiKeyStore: { disableForUser: mocks.disableForUser }
}));
vi.mock('#lib/server/auth/welcome.js', () => ({ sendWelcome: mocks.sendWelcome }));
vi.mock('#lib/server/email/index.js', () => ({
	sendPasswordChangedEmail: mocks.sendPasswordChangedEmail
}));
vi.mock('#lib/server/notifications/index.js', () => ({ sendAuthAlerts: vi.fn<() => void>() }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

import { actions, load } from '../../routes/(app)/admin/users/+page.server';

const ADMIN = { id: 'admin-1', role: 'admin' };
const PLAIN = { id: 'user-1', role: 'user' };
const LISTED = { id: 'user-2', name: 'Listed', email: 'listed@example.com' };

const url = new URL('https://mealplanner.example.com/admin/users');

// Sentry's Vite plugin wraps `load` and reads `event.request`/`url`/`route`.
const loadAs = (user: unknown) =>
	load({ locals: { user }, url, request: new Request(url), route: { id: null } } as never);

const run = (name: keyof typeof actions, fields: Record<string, string>, user: unknown = ADMIN) =>
	actions[name]({
		locals: { user },
		request: new Request(url, { method: 'POST', body: new URLSearchParams(fields) })
	} as never);

beforeEach(() => {
	vi.clearAllMocks();
	mocks.api.getUser.mockResolvedValue(LISTED);
	mocks.api.banUser.mockResolvedValue({ user: LISTED });
	mocks.disableForUser.mockResolvedValue(1);
});

describe('admin users load', () => {
	it("lists the users with their sessions and this app's ADMIN_USER_IDS admins", async () => {
		mocks.api.listUsers.mockResolvedValue({
			users: [LISTED, { id: 'env-admin', name: 'Env', email: 'env@example.com', role: 'user' }]
		});
		mocks.findMany.mockResolvedValue([{ id: 's1', userId: LISTED.id }]);

		expect(await loadAs(ADMIN)).toMatchObject({
			currentUserId: ADMIN.id,
			users: [
				{ id: LISTED.id, envAdmin: false, sessions: [{ id: 's1' }] },
				{ id: 'env-admin', envAdmin: true, sessions: [] }
			]
		});
	});

	it('refuses a non-admin before reading any users', async () => {
		const refusal = await Promise.resolve(loadAs(PLAIN)).catch((err: unknown) => err);

		expect(isHttpError(refusal, 403)).toBe(true);
		expect(mocks.api.listUsers).not.toHaveBeenCalled();
	});
});

describe('admin users actions', () => {
	it.each([
		'setRole',
		'banUser',
		'unbanUser',
		'removeUser',
		'createUser',
		'sendWelcomeEmail',
		'setPassword',
		'revokeSession'
	] as const)('%s refuses a non-admin', async (name) => {
		expect(await run(name, { userId: LISTED.id }, PLAIN)).toMatchObject({ status: 403 });
	});

	it("banUser disables the user's API keys", async () => {
		await run('banUser', { userId: LISTED.id });

		expect(mocks.disableForUser).toHaveBeenCalledWith(LISTED.id);
	});

	it('sendWelcomeEmail emails the user', async () => {
		await run('sendWelcomeEmail', { userId: LISTED.id });

		expect(mocks.sendWelcome).toHaveBeenCalledWith(LISTED);
	});

	it('createUser points the ALLOWED_EMAILS command at this Fly app', async () => {
		mocks.api.createUser.mockResolvedValue({ user: { ...LISTED, email: 'new@example.com' } });

		expect(
			await run('createUser', { name: 'New', email: 'new@example.com', role: 'user' })
		).toMatchObject({ allowlistCommand: expect.stringMatching(/-a mealplanner-test$/) });
		expect(mocks.sendWelcome).not.toHaveBeenCalled();
	});

	it('setPassword and revokeSession act on the chosen user', async () => {
		await run('setPassword', { userId: LISTED.id, newPassword: 'a-long-enough-password' });
		await run('revokeSession', { userId: LISTED.id });

		expect(mocks.api.setUserPassword).toHaveBeenCalledWith(
			expect.objectContaining({
				body: { userId: LISTED.id, newPassword: 'a-long-enough-password' }
			})
		);
		expect(mocks.sendPasswordChangedEmail).toHaveBeenCalledWith(
			expect.objectContaining({ to: LISTED.email })
		);
		expect(mocks.api.revokeUserSessions).toHaveBeenLastCalledWith(
			expect.objectContaining({ body: { userId: LISTED.id } })
		);
	});
});
