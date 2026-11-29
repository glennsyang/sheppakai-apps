// Runs the Contribution write module against an in-memory SQLite database. The Archived-goal
// guards live in the Savings Goal module and are tested there.
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { contribution, savingsGoal } from '../schema';
import { createTestDb, TEST_USER, type TestDb } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import { contributionQueries } from '../queries/contributions';
import {
	type ContributionInput,
	createContribution,
	deleteContribution,
	updateContribution
} from './contributions';

let db: TestDb;

const input: ContributionInput = { amount: 25, date: '2026-03-01', description: 'Payday' };

function storedContribution(id: string) {
	return db.select().from(contribution).where(eq(contribution.id, id)).get();
}

beforeEach(() => {
	db = createTestDb();
	state.db = db;
	db.insert(savingsGoal)
		.values([
			{ id: 'goal-trip', userId: TEST_USER.id, name: 'Trip', targetAmount: 1000 },
			{ id: 'goal-car', userId: TEST_USER.id, name: 'Car', targetAmount: 5000 }
		])
		.run();
});

describe('createContribution', () => {
	it('stores the row against the goal and returns it with the goal', async () => {
		const created = await createContribution('goal-trip', input, TEST_USER.id);

		const row = storedContribution(created.id);
		expect(row).toMatchObject({
			goalId: 'goal-trip',
			userId: TEST_USER.id,
			amount: 25,
			description: 'Payday'
		});
		expect(row?.date).toMatch(/^2026-03-01 \d{2}:\d{2}:\d{2}$/);
		expect(created.goal?.name).toBe('Trip');
	});

	it('stores an empty description as null', async () => {
		const created = await createContribution(
			'goal-trip',
			{ ...input, description: '' },
			TEST_USER.id
		);

		expect(storedContribution(created.id)?.description).toBeNull();
	});
});

describe('updateContribution', () => {
	it('overwrites the fields, bumps updatedAt and keeps the owner', async () => {
		const { id } = await createContribution('goal-trip', input, TEST_USER.id);
		const later = new Date('2030-01-01T00:00:00Z');

		vi.useFakeTimers({ now: later, toFake: ['Date'] });
		try {
			await updateContribution(id, 'goal-trip', { amount: 40, date: '2026-03-02' });
		} finally {
			vi.useRealTimers();
		}

		expect(storedContribution(id)).toMatchObject({
			goalId: 'goal-trip',
			amount: 40,
			description: null,
			userId: TEST_USER.id,
			updatedAt: later
		});
	});
});

describe('deleteContribution', () => {
	it('removes only that Contribution', async () => {
		const keep = await createContribution('goal-trip', input, TEST_USER.id);
		const drop = await createContribution('goal-trip', input, TEST_USER.id);

		await deleteContribution(drop.id);

		expect(storedContribution(drop.id)).toBeUndefined();
		expect(storedContribution(keep.id)).toBeDefined();
	});
});

describe('contributionQueries.findByGoalId', () => {
	it("returns only that goal's Contributions", async () => {
		const trip = await createContribution('goal-trip', input, TEST_USER.id);
		await createContribution('goal-car', input, TEST_USER.id);

		const rows = await contributionQueries.findByGoalId('goal-trip');

		expect(rows.map((row) => row.id)).toEqual([trip.id]);
	});
});
