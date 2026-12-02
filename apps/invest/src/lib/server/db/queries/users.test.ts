// Runs the real account and session queries against an in-memory SQLite database.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { account, session, user } from '../schema';
import { createTestDb, ids, TEST_USER } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { accountQueries, sessionQueries } from './users';

beforeEach(() => {
	const db = createTestDb();
	state.db = db;
	db.insert(user)
		.values({ id: 'user-b', name: 'Bo', email: 'bo@example.com', emailVerified: true })
		.run();
	db.insert(account)
		.values([
			{ id: 'acct-a', userId: TEST_USER.id, accountId: 'a', providerId: 'credential' },
			{ id: 'acct-b', userId: 'user-b', accountId: 'b', providerId: 'credential' }
		])
		.run();
	const expiresAt = new Date('2027-01-01T00:00:00Z');
	db.insert(session)
		.values([
			{
				id: 'a-old',
				userId: TEST_USER.id,
				token: 'tok-1',
				expiresAt,
				createdAt: new Date('2026-01-01T00:00:00Z')
			},
			{
				id: 'b-mid',
				userId: 'user-b',
				token: 'tok-2',
				expiresAt,
				createdAt: new Date('2026-02-01T00:00:00Z')
			},
			{
				id: 'a-new',
				userId: TEST_USER.id,
				token: 'tok-3',
				expiresAt,
				createdAt: new Date('2026-03-01T00:00:00Z'),
				ipAddress: '203.0.113.7'
			}
		])
		.run();
});

describe('accountQueries.findByUserId', () => {
	it("returns that user's account", async () => {
		expect((await accountQueries.findByUserId('user-b'))?.id).toBe('acct-b');
	});
});

describe('sessionQueries.findSummariesByUserIds', () => {
	it('returns sessions for every listed user, newest first', async () => {
		const rows = await sessionQueries.findSummariesByUserIds([TEST_USER.id, 'user-b']);

		expect(ids(rows)).toEqual(['a-new', 'b-mid', 'a-old']);
		expect(rows[0].ipAddress).toBe('203.0.113.7');
	});

	it('never returns the session token', async () => {
		const rows = await sessionQueries.findSummariesByUserIds([TEST_USER.id]);

		for (const row of rows) expect(row).not.toHaveProperty('token');
	});

	it('returns an empty list when no users are given', async () => {
		await expect(sessionQueries.findSummariesByUserIds([])).resolves.toEqual([]);
	});
});
