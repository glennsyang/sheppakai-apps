import { beforeEach, describe, expect, it, vi } from 'vitest';

import { account, user } from '../schema';
import { createTestDb, TEST_USER } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { accountQueries } from './users';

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
});

describe('accountQueries.findByUserId', () => {
	it("returns that user's account", async () => {
		expect((await accountQueries.findByUserId('user-b'))?.id).toBe('acct-b');
	});
});
