// Runs the Savings Goal module against an in-memory SQLite database, so the Goal Status rules are
// checked against what is actually stored, not against a hand-built fake of the queries.
import { ApiWriteError } from '@sheppakai/shared/api-write';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { contribution, savingsGoal } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER, type TestDb } from '#lib/server/db/test-db.js';
import type { SavingsGoalStatus } from '#lib/types.js';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import {
	addContribution,
	createGoal,
	deleteGoal,
	editContribution,
	goalsWithProgress,
	removeContribution,
	statusForProgress,
	unarchiveGoal,
	updateGoal
} from './goals';

let db: TestDb;

const contributionInput = { amount: 100, date: '2026-11-01' };
const goalInput = { name: 'Trip', targetAmount: 1000, targetDate: '2027-06-01' };

function addGoal(id: string, status: SavingsGoalStatus, targetAmount = 1000) {
	db.insert(savingsGoal).values({ id, status, targetAmount, name: id, userId: TEST_USER.id }).run();
}

/** Seeds a Contribution straight into the table, bypassing the module's rules. */
function seedContribution(id: string, goalId: string, amount: number, date = '2026-10-01') {
	db.insert(contribution).values({ id, goalId, amount, date, userId: TEST_USER.id }).run();
}

function statusOf(goalId: string) {
	return db.select().from(savingsGoal).where(eq(savingsGoal.id, goalId)).get()?.status;
}

function contributionIds(goalId: string) {
	return db
		.select()
		.from(contribution)
		.where(eq(contribution.goalId, goalId))
		.all()
		.map((row) => row.id);
}

async function refusal(promise: Promise<unknown>): Promise<ApiWriteError> {
	const error = await promise.then(
		() => undefined,
		(e: unknown) => e
	);
	expect(error).toBeInstanceOf(ApiWriteError);
	return error as ApiWriteError;
}

beforeEach(() => {
	db = createTestDb();
	state.db = db;
});

afterEach(() => {
	vi.useRealTimers();
});

describe('statusForProgress', () => {
	it.each([
		['active', 500, 'active'],
		['active', 1000, 'completed'],
		['active', 1500, 'completed'],
		['paused', 500, 'paused'],
		['paused', 1000, 'completed'],
		['completed', 500, 'active'],
		['completed', 1000, 'completed'],
		['archived', 500, 'archived'],
		['archived', 1000, 'archived']
	] as const)('%s with %d of 1000 → %s', (status, current, expected) => {
		expect(statusForProgress(status, current, 1000)).toBe(expected);
	});
});

describe('goalsWithProgress', () => {
	it('adds progress and an ETA from the Contribution totals, leaving out Archived goals', async () => {
		vi.useFakeTimers({ now: new Date('2026-11-15T12:00:00Z'), toFake: ['Date'] });
		addGoal('trip', 'active');
		addGoal('empty', 'active');
		addGoal('old', 'archived');
		seedContribution('c1', 'trip', 150, '2026-09-01 10:00:00');
		seedContribution('c2', 'trip', 250, '2026-11-01 10:00:00');
		seedContribution('c3', 'old', 999);

		const goals = await goalsWithProgress();
		const trip = goals.find((goal) => goal.id === 'trip');
		const empty = goals.find((goal) => goal.id === 'empty');

		expect(goals.map((goal) => goal.id).sort()).toEqual(['empty', 'trip']);
		expect(trip).toMatchObject({ currentAmount: 400, percentage: 40 });
		expect(trip?.monthlyRate).toBeGreaterThan(0);
		expect(trip?.etaDate).not.toBeNull();
		expect(empty).toMatchObject({ currentAmount: 0, percentage: 0 });
	});

	it('caps the percentage at 100', async () => {
		addGoal('trip', 'completed', 100);
		seedContribution('c1', 'trip', 250);

		const [trip] = await goalsWithProgress();

		expect(trip.percentage).toBe(100);
	});

	it('is empty when there are no goals', async () => {
		expect(await goalsWithProgress()).toEqual([]);
	});
});

describe('addContribution', () => {
	it('refuses an Archived goal with 409 and stores nothing', async () => {
		addGoal('goal-1', 'archived');

		const error = await refusal(addContribution('goal-1', contributionInput, TEST_USER.id));

		expect(error).toMatchObject({ status: 409, code: 'conflict' });
		expect(contributionIds('goal-1')).toEqual([]);
	});

	it('refuses a missing goal with 404', async () => {
		const error = await refusal(addContribution('nope', contributionInput, TEST_USER.id));

		expect(error.status).toBe(404);
	});

	it('marks the goal Completed when it reaches the target', async () => {
		addGoal('goal-1', 'active');
		seedContribution('c0', 'goal-1', 900);

		const created = await addContribution('goal-1', contributionInput, TEST_USER.id);

		expect(statusOf('goal-1')).toBe('completed');
		expect(created.goal.status).toBe('completed');
	});

	it('accepts a Paused goal and leaves it Paused below target', async () => {
		addGoal('goal-1', 'paused');

		await addContribution('goal-1', contributionInput, TEST_USER.id);

		expect(contributionIds('goal-1')).toHaveLength(1);
		expect(statusOf('goal-1')).toBe('paused');
	});
});

describe('editContribution', () => {
	it('moves a goal back to Active when it drops below target', async () => {
		addGoal('goal-1', 'completed');
		seedContribution('c1', 'goal-1', 1000);

		await editContribution('c1', 'goal-1', { ...contributionInput, amount: 800 });

		expect(statusOf('goal-1')).toBe('active');
	});

	it('updates both goals when the Contribution moves to another goal', async () => {
		addGoal('goal-1', 'completed');
		addGoal('goal-2', 'active');
		seedContribution('c1', 'goal-1', 1000);

		await editContribution('c1', 'goal-2', { ...contributionInput, amount: 1000 });

		expect(contributionIds('goal-2')).toEqual(['c1']);
		expect(statusOf('goal-1')).toBe('active');
		expect(statusOf('goal-2')).toBe('completed');
	});

	it('refuses when either goal is Archived and leaves the Contribution alone', async () => {
		addGoal('goal-1', 'active');
		addGoal('goal-2', 'archived');
		seedContribution('c1', 'goal-1', 100);

		await refusal(editContribution('c1', 'goal-2', contributionInput));

		expect(contributionIds('goal-1')).toEqual(['c1']);
	});

	it('refuses a missing Contribution with 404', async () => {
		addGoal('goal-1', 'active');

		const error = await refusal(editContribution('nope', 'goal-1', contributionInput));

		expect(error.status).toBe(404);
	});
});

describe('removeContribution', () => {
	it('moves a Completed goal back to Active', async () => {
		addGoal('goal-1', 'completed');
		seedContribution('c1', 'goal-1', 1000);

		await removeContribution('c1');

		expect(contributionIds('goal-1')).toEqual([]);
		expect(statusOf('goal-1')).toBe('active');
	});

	it('refuses on an Archived goal and keeps the Contribution', async () => {
		addGoal('goal-1', 'archived');
		seedContribution('c1', 'goal-1', 1000);

		await refusal(removeContribution('c1'));

		expect(contributionIds('goal-1')).toEqual(['c1']);
	});
});

describe('createGoal', () => {
	it('starts Active even when Completed is asked for', async () => {
		await createGoal({ ...goalInput, status: 'completed' }, TEST_USER.id);

		expect(db.select().from(savingsGoal).all()).toEqual([
			expect.objectContaining({ name: 'Trip', status: 'active', userId: TEST_USER.id })
		]);
	});

	it('refuses to create an Archived goal', async () => {
		await refusal(createGoal({ ...goalInput, status: 'archived' }, TEST_USER.id));

		expect(db.select().from(savingsGoal).all()).toEqual([]);
	});
});

describe('updateGoal', () => {
	it('refuses to archive a goal that is not Completed', async () => {
		addGoal('goal-1', 'active');

		const error = await refusal(updateGoal('goal-1', { ...goalInput, status: 'archived' }));

		expect(error.message).toBe('Only completed goals can be archived.');
		expect(statusOf('goal-1')).toBe('active');
	});

	it('archives a Completed goal', async () => {
		addGoal('goal-1', 'completed');
		seedContribution('c1', 'goal-1', 1000);

		await updateGoal('goal-1', { ...goalInput, status: 'archived' });

		expect(statusOf('goal-1')).toBe('archived');
	});

	it('completes a goal whose target is lowered to its progress', async () => {
		addGoal('goal-1', 'active');
		seedContribution('c1', 'goal-1', 600);

		await updateGoal('goal-1', { ...goalInput, targetAmount: 500, status: 'active' });

		expect(statusOf('goal-1')).toBe('completed');
	});
});

describe('deleteGoal', () => {
	it('refuses a goal with Contributions', async () => {
		addGoal('goal-1', 'active');
		seedContribution('c1', 'goal-1', 10);
		seedContribution('c2', 'goal-1', 10);

		const error = await refusal(deleteGoal('goal-1'));

		expect(error.message).toBe('Cannot delete goal. Please delete all 2 contribution(s) first.');
		expect(statusOf('goal-1')).toBe('active');
	});

	it('deletes a goal with no Contributions', async () => {
		addGoal('goal-1', 'active');

		await deleteGoal('goal-1');

		expect(statusOf('goal-1')).toBeUndefined();
	});
});

describe('unarchiveGoal', () => {
	it('restores to Completed when the target is reached', async () => {
		addGoal('goal-1', 'archived');
		seedContribution('c1', 'goal-1', 1000);

		await unarchiveGoal('goal-1');

		expect(statusOf('goal-1')).toBe('completed');
	});

	it('restores to Active below target', async () => {
		addGoal('goal-1', 'archived');
		seedContribution('c1', 'goal-1', 200);

		await unarchiveGoal('goal-1');

		expect(statusOf('goal-1')).toBe('active');
	});
});
