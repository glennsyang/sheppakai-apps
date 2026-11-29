// Runs the real Savings Goal queries against an in-memory SQLite database.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { savingsGoal } from '../schema';
import { createTestDb, ids, TEST_USER } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { savingsGoalQueries } from './savings-goals';

beforeEach(() => {
	const db = createTestDb();
	state.db = db;
	db.insert(savingsGoal)
		.values(
			(
				[
					['trip', 'Trip', 'active'],
					['car', 'Car', 'completed'],
					['boat', 'Boat', 'paused'],
					['old', 'Old', 'archived']
				] as const
			).map(([id, name, status]) => ({
				id,
				name,
				status,
				userId: TEST_USER.id,
				targetAmount: 1000
			}))
		)
		.run();
});

describe('savingsGoalQueries.findAll', () => {
	it('returns every goal except archived ones, by name', async () => {
		expect(ids(await savingsGoalQueries.findAll())).toEqual(['boat', 'car', 'trip']);
	});

	it('still hides archived goals when the caller passes its own options', async () => {
		const rows = await savingsGoalQueries.findAll({ where: undefined, with: {} });

		expect(ids(rows)).not.toContain('old');
	});
});

describe('savingsGoalQueries.findArchived', () => {
	it('returns only archived goals', async () => {
		expect(ids(await savingsGoalQueries.findArchived())).toEqual(['old']);
	});
});
