// Runs the Budget threshold alert against real schema rows in an in-memory SQLite database, so the
// Budget lookup is exercised for real instead of through a mocked findMany (#370). The alert goes
// through the real Push Sender to every Household member's devices; only the transport is fake.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as schema from '../db/schema';
import { createTestDb, type TestDb } from '../db/test-db';
import type { SentPush } from '../push/test-push';

const state = vi.hoisted(() => ({ db: undefined as TestDb | undefined, pushes: [] as SentPush[] }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/push/index.js', async () =>
	(await import('../push/test-push')).testPushModule(() => state.db, state.pushes)
);

import {
	buildExpenseBudgetAlertUpdateContext,
	evaluateCreatedExpenseBudgetAlert,
	evaluateUpdatedExpenseBudgetAlert
} from './budget-threshold-alerts';

let db: TestDb;

function insertExpense(id: string, userId: string, amount: number) {
	const row = {
		id,
		userId,
		categoryId: 'cat-groceries',
		amount,
		payee: 'Store',
		notes: '',
		date: '2026-03-10',
		excludedFromBudget: false
	};
	db.insert(schema.expense).values(row).run();
	return row;
}

function subscribe(userId: string, device: string) {
	db.insert(schema.pushSubscription)
		.values({
			userId,
			endpoint: `https://push.example.com/${device}`,
			p256dh: `${device}-p256dh`,
			auth: `${device}-auth`
		})
		.run();
}

const receivedBy = () => state.pushes.map((push) => push.endpoint).sort();

beforeEach(() => {
	// createTestDb holds user A (Ada); user B (Bo) is the other Household member.
	db = createTestDb();
	db.insert(schema.user)
		.values({ id: 'user-b', name: 'Bo', email: 'bo@example.com', emailVerified: true })
		.run();
	// User A sets the Budget.
	db.insert(schema.budget)
		.values({
			userId: 'user-a',
			categoryId: 'cat-groceries',
			amount: 100,
			month: '03',
			year: '2026'
		})
		.run();
	state.db = db;
	state.pushes.length = 0;
});

describe('Budget threshold alert across Household members', () => {
	it("pushes a near alert to every member's devices, including the member who didn't write the Expense", async () => {
		subscribe('user-a', 'ada-phone');
		subscribe('user-a', 'ada-laptop');
		subscribe('user-b', 'bo-phone');
		const created = insertExpense('tx-1', 'user-b', 95);

		await evaluateCreatedExpenseBudgetAlert(created);

		expect(receivedBy()).toEqual([
			'https://push.example.com/ada-laptop',
			'https://push.example.com/ada-phone',
			'https://push.example.com/bo-phone'
		]);
		expect(state.pushes[0]?.payload).toEqual({
			title: 'Category at 90% of budget',
			body: 'Groceries reached 95% of the March 2026 budget: $95.00 of $100.00 spent.',
			url: '/budget?month=03&year=2026&category=cat-groceries',
			tag: 'budget-alert-cat-groceries-2026-03'
		});
	});

	it('pushes an over alert when user B edits their Expense over a Budget user A created', async () => {
		subscribe('user-a', 'ada-phone');
		subscribe('user-b', 'bo-phone');
		insertExpense('tx-1', 'user-b', 50);
		const context = await buildExpenseBudgetAlertUpdateContext('tx-1');
		db.update(schema.expense).set({ amount: 120 }).run();

		await evaluateUpdatedExpenseBudgetAlert({ amount: 120 }, context);

		expect(receivedBy()).toEqual([
			'https://push.example.com/ada-phone',
			'https://push.example.com/bo-phone'
		]);
		expect(state.pushes[0]).toMatchObject({
			payload: {
				title: 'Category over budget',
				body: 'Groceries is over the March 2026 budget at 120%: $120.00 of $100.00 spent.',
				url: '/budget?month=03&year=2026&category=cat-groceries'
			},
			urgency: 'high'
		});
	});

	it('skips members with no subscription without error', async () => {
		subscribe('user-a', 'ada-phone');
		const created = insertExpense('tx-1', 'user-b', 95);

		await expect(evaluateCreatedExpenseBudgetAlert(created)).resolves.toBeUndefined();

		expect(receivedBy()).toEqual(['https://push.example.com/ada-phone']);
	});

	it('does not push when spend stays below 90% of the Budget', async () => {
		subscribe('user-a', 'ada-phone');
		const created = insertExpense('tx-1', 'user-b', 40);

		await evaluateCreatedExpenseBudgetAlert(created);

		expect(state.pushes).toEqual([]);
	});
});
