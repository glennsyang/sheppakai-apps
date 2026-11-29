// Runs the Expense write module against an in-memory SQLite database. The Budget alert is stubbed
// here (it has its own tests); these check what lands in the table and when the alert runs.
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { expense } from '../schema';
import { createTestDb, TEST_USER, type TestDb } from '../test-db';

const state = vi.hoisted(() => ({
	db: undefined as unknown,
	evaluateCreated: vi.fn<(row: unknown) => Promise<void>>(async () => undefined),
	buildUpdateContext: vi.fn<(id: string) => Promise<unknown>>(),
	evaluateUpdated: vi.fn<(row: unknown, context: unknown) => Promise<void>>(async () => undefined)
}));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/notifications/budget-threshold-alerts.js', () => ({
	evaluateCreatedExpenseBudgetAlert: state.evaluateCreated,
	buildExpenseBudgetAlertUpdateContext: state.buildUpdateContext,
	evaluateUpdatedExpenseBudgetAlert: state.evaluateUpdated
}));

import { createExpense, deleteExpense, type ExpenseInput, updateExpense } from './expenses';

let db: TestDb;

const input: ExpenseInput = {
	amount: 42.5,
	payee: 'Grocery Store',
	notes: 'Weekly shop',
	date: '2026-03-15',
	excludedFromBudget: false,
	categoryId: 'cat-groceries'
};

function storedExpense(id: string) {
	return db.select().from(expense).where(eq(expense.id, id)).get();
}

beforeEach(() => {
	db = createTestDb();
	state.db = db;
	// Snapshot the stored amount when the alert context is built, so the test can tell whether
	// it was read before or after the update.
	state.buildUpdateContext.mockImplementation(async (id) => ({
		amountWhenRead: storedExpense(id)?.amount
	}));
});

describe('createExpense', () => {
	it('stores the row for the user with a local timestamp on the chosen date', async () => {
		const created = await createExpense({ ...input, gstAmount: 2.1 }, TEST_USER.id);

		const row = storedExpense(created.id);
		expect(row).toMatchObject({
			userId: TEST_USER.id,
			amount: 42.5,
			gstAmount: 2.1,
			payee: 'Grocery Store',
			categoryId: 'cat-groceries',
			excludedFromBudget: false
		});
		expect(row?.date).toMatch(/^2026-03-15 \d{2}:\d{2}:\d{2}$/);
	});

	it('returns the saved Expense with its category', async () => {
		const created = await createExpense(input, TEST_USER.id);

		expect(created.category?.name).toBe('Groceries');
		expect(created.user).toEqual({ id: TEST_USER.id, name: TEST_USER.name });
	});

	it('runs the Budget alert for the stored row', async () => {
		const created = await createExpense(input, TEST_USER.id);

		expect(state.evaluateCreated).toHaveBeenCalledWith(
			expect.objectContaining({ id: created.id, categoryId: 'cat-groceries', amount: 42.5 })
		);
	});
});

describe('updateExpense', () => {
	let id: string;

	beforeEach(async () => {
		id = (await createExpense({ ...input, gstAmount: 2.1 }, TEST_USER.id)).id;
	});

	it('overwrites the fields, clears a GST amount left out, and keeps the owner', async () => {
		await updateExpense(id, {
			...input,
			amount: 99,
			date: '2026-04-01',
			excludedFromBudget: true,
			categoryId: 'cat-business'
		});

		const row = storedExpense(id);
		expect(row).toMatchObject({
			amount: 99,
			gstAmount: null,
			excludedFromBudget: true,
			categoryId: 'cat-business',
			userId: TEST_USER.id
		});
		expect(row?.date).toMatch(/^2026-04-01 /);
	});

	it('bumps updatedAt', async () => {
		const before = storedExpense(id)?.updatedAt;
		vi.useFakeTimers({ now: new Date('2030-01-01T00:00:00Z'), toFake: ['Date'] });
		try {
			await updateExpense(id, input);
		} finally {
			vi.useRealTimers();
		}

		expect(storedExpense(id)?.updatedAt.getTime()).toBeGreaterThan(before?.getTime() ?? 0);
	});

	it('reads the Expense before changing it and checks the Budget alert against that', async () => {
		await updateExpense(id, { ...input, amount: 99 });

		expect(state.evaluateUpdated).toHaveBeenCalledWith(
			expect.objectContaining({ amount: 99, categoryId: 'cat-groceries' }),
			{ amountWhenRead: 42.5 }
		);
	});
});

describe('deleteExpense', () => {
	it('removes only that Expense', async () => {
		const keep = await createExpense(input, TEST_USER.id);
		const drop = await createExpense(input, TEST_USER.id);

		await deleteExpense(drop.id);

		expect(storedExpense(drop.id)).toBeUndefined();
		expect(storedExpense(keep.id)).toBeDefined();
	});
});
