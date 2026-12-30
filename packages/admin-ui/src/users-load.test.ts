import { error, isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createUsersLoad } from './users-load';

const ADMIN = { id: 'admin-1', email: 'admin@example.com', role: 'admin' };
const CREATED = new Date('2026-01-15T12:00:00Z');

const listUsers = vi.fn<(ctx: unknown) => Promise<{ users: never[] }>>();
const findMany = vi.fn<(query: { model: string }) => Promise<unknown[]>>();
const assertAdmin = vi.fn<(locals: App.Locals) => { id: string }>();
const logger = { error: vi.fn<(message: string, error?: unknown) => void>() };

const load = createUsersLoad({
	assertAdmin,
	isEnvAdmin: (user) => user.id === 'env-admin',
	auth: {
		api: { listUsers },
		$context: Promise.resolve({ adapter: { findMany: findMany as never } })
	},
	logger
});

const event = {
	locals: {} as App.Locals,
	request: new Request('https://app.example.com/admin/users')
};

function user(id: string, extra: Record<string, unknown> = {}) {
	return { id, name: id, email: `${id}@example.com`, createdAt: CREATED, ...extra } as never;
}

beforeEach(() => {
	vi.resetAllMocks();
	assertAdmin.mockReturnValue(ADMIN);
	listUsers.mockResolvedValue({ users: [] });
	findMany.mockResolvedValue([]);
});

describe('createUsersLoad', () => {
	it('refuses a non-admin before reading any users', async () => {
		assertAdmin.mockImplementation(() => {
			throw error(403, 'Forbidden');
		});

		const refusal = await load(event).catch((err: unknown) => err);

		expect(isHttpError(refusal, 403)).toBe(true);
		expect(listUsers).not.toHaveBeenCalled();
	});

	it('returns each user with their own sessions, and who is asking', async () => {
		listUsers.mockResolvedValue({ users: [user('ada'), user('bo')] });
		const session = { createdAt: CREATED, expiresAt: CREATED, ipAddress: '203.0.113.7' };
		findMany.mockResolvedValue([
			{ id: 's1', userId: 'ada', ...session },
			{ id: 's2', userId: 'ada', ...session }
		]);

		const data = await load(event);

		expect(data.currentUserId).toBe('admin-1');
		expect(data.users.map((u) => [u.id, u.sessions.map((s) => s.id)])).toEqual([
			['ada', ['s1', 's2']],
			['bo', []]
		]);
	});

	it('sends the browser only what the page shows, never a session token', async () => {
		listUsers.mockResolvedValue({
			users: [user('ada', { role: 'user', banned: true, banReason: 'spam', image: 'secret.png' })]
		});
		// An adapter that ignores `select` returns whole rows.
		findMany.mockResolvedValue([
			{
				id: 's1',
				userId: 'ada',
				token: 'bearer-secret',
				userAgent: 'Firefox',
				ipAddress: null,
				createdAt: CREATED,
				expiresAt: CREATED
			}
		]);

		expect((await load(event)).users).toEqual([
			{
				id: 'ada',
				name: 'ada',
				email: 'ada@example.com',
				role: 'user',
				envAdmin: false,
				banned: true,
				banReason: 'spam',
				createdAt: CREATED,
				sessions: [{ id: 's1', ipAddress: null, createdAt: CREATED, expiresAt: CREATED }]
			}
		]);
	});

	it('flags a user listed in ADMIN_USER_IDS, whatever their role', async () => {
		listUsers.mockResolvedValue({
			users: [user('env-admin', { role: 'user' }), user('ada', { role: 'admin' })]
		});

		const { users } = await load(event);

		expect(users.map((u) => [u.id, u.role, u.envAdmin])).toEqual([
			['env-admin', 'user', true],
			['ada', 'admin', false]
		]);
	});

	it("passes on better-auth's own refusal instead of showing a load error", async () => {
		listUsers.mockImplementation(() => {
			throw error(403, 'Forbidden');
		});

		const refusal = await load(event).catch((err: unknown) => err);

		expect(isHttpError(refusal, 403)).toBe(true);
	});

	it.each([
		['users', listUsers],
		['sessions', findMany]
	])('logs a failed read of the %s and returns a loadError', async (_what, read) => {
		const failure = new Error('db down');
		listUsers.mockResolvedValue({ users: [user('ada')] });
		read.mockRejectedValue(failure);

		await expect(load(event)).resolves.toEqual({
			users: [],
			currentUserId: 'admin-1',
			loadError: 'Failed to load users. Please try refreshing the page.'
		});
		expect(logger.error).toHaveBeenCalledWith('Failed to load users', failure);
	});
});
