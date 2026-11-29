// Runs the real Expense queries against an in-memory SQLite database, so each test checks which
// rows come back rather than how the WHERE clause was assembled.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { expense } from '../schema';
import { createTestDb, ids, TEST_USER, type TestDb } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { expenseQueries } from './expenses';

let db: TestDb;

type ExpenseRow = Partial<typeof expense.$inferInsert> & { id: string; date: string };

function addExpenses(...rows: ExpenseRow[]) {
	db.insert(expense)
		.values(
			rows.map((row) => ({
				userId: TEST_USER.id,
				categoryId: 'cat-groceries',
				amount: 10,
				payee: 'Store',
				notes: '',
				...row
			}))
		)
		.run();
}

beforeEach(() => {
	db = createTestDb();
	state.db = db;
});

describe('expenseQueries.findByDateRange', () => {
	it('includes both boundary days, even late in the evening, and returns newest first', async () => {
		addExpenses(
			{ id: 'before', date: '2026-02-28 23:59:59' },
			{ id: 'first-day', date: '2026-03-01 00:00:00' },
			{ id: 'mid', date: '2026-03-15 12:00:00' },
			{ id: 'last-day-late', date: '2026-03-31 23:30:00' },
			{ id: 'after', date: '2026-04-01 00:00:00' }
		);

		const rows = await expenseQueries.findByDateRange('2026-03-01', '2026-03-31');

		expect(ids(rows)).toEqual(['last-day-late', 'mid', 'first-day']);
	});

	it('loads the category with each row', async () => {
		addExpenses({ id: 'e1', date: '2026-03-10 09:00:00' });

		const [row] = await expenseQueries.findByDateRange('2026-03-01', '2026-03-31');

		expect(row.category?.name).toBe('Groceries');
	});
});

describe('expenseQueries.findByMonth', () => {
	it.each([
		['February in a leap year', 2, 2024, '2024-02-29 20:00:00', '2024-03-01 00:00:00'],
		['February in a non-leap year', 2, 2026, '2026-02-28 20:00:00', '2026-03-01 00:00:00'],
		['December', 12, 2025, '2025-12-31 20:00:00', '2026-01-01 00:00:00']
	])('covers the whole of %s', async (_name, month, year, lastDay, nextMonth) => {
		addExpenses({ id: 'in', date: lastDay }, { id: 'out', date: nextMonth });

		expect(ids(await expenseQueries.findByMonth(month, year))).toEqual(['in']);
	});
});

describe('budget inclusion', () => {
	beforeEach(() => {
		addExpenses(
			{ id: 'counted', date: '2026-03-10 09:00:00', excludedFromBudget: false },
			{ id: 'excluded', date: '2026-03-11 09:00:00', excludedFromBudget: true }
		);
	});

	it('findByDateRangeIncludedInBudget returns only budget-counted expenses', async () => {
		const rows = await expenseQueries.findByDateRangeIncludedInBudget('2026-03-01', '2026-03-31');

		expect(ids(rows)).toEqual(['counted']);
	});

	it('findByDateRangeExcludedFromBudget returns only excluded expenses', async () => {
		const rows = await expenseQueries.findByDateRangeExcludedFromBudget('2026-03-01', '2026-03-31');

		expect(ids(rows)).toEqual(['excluded']);
	});
});

describe('expenseQueries.findByCategory', () => {
	beforeEach(() => {
		addExpenses(
			{ id: 'groceries-jan', date: '2026-01-10 09:00:00' },
			{ id: 'groceries-mar', date: '2026-03-10 09:00:00' },
			{ id: 'business-mar', date: '2026-03-12 09:00:00', categoryId: 'cat-business' }
		);
	});

	it('returns every expense in the category when no range is given', async () => {
		expect(ids(await expenseQueries.findByCategory('cat-groceries'))).toEqual([
			'groceries-mar',
			'groceries-jan'
		]);
	});

	it('narrows to the date range when one is given', async () => {
		const rows = await expenseQueries.findByCategory('cat-groceries', {
			start: '2026-03-01',
			end: '2026-03-31'
		});

		expect(ids(rows)).toEqual(['groceries-mar']);
	});
});

describe('expenseQueries.findByDateRangeExcludingCategory', () => {
	beforeEach(() => {
		addExpenses(
			{ id: 'with-gst', date: '2026-03-10 09:00:00', gstAmount: 1.5 },
			{ id: 'zero-gst', date: '2026-03-11 09:00:00', gstAmount: 0 },
			{ id: 'no-gst', date: '2026-03-12 09:00:00' },
			{ id: 'excluded-category', date: '2026-03-13 09:00:00', categoryId: 'cat-business' }
		);
	});

	it('leaves out the excluded category', async () => {
		const rows = await expenseQueries.findByDateRangeExcludingCategory(
			'2026-03-01',
			'2026-03-31',
			'cat-business'
		);

		expect(ids(rows)).toEqual(['no-gst', 'zero-gst', 'with-gst']);
	});

	it('keeps only expenses with a positive GST amount when GST is required', async () => {
		const rows = await expenseQueries.findByDateRangeExcludingCategory(
			'2026-03-01',
			'2026-03-31',
			'cat-business',
			true
		);

		expect(ids(rows)).toEqual(['with-gst']);
	});
});

describe('expenseQueries.search', () => {
	it('matches the term anywhere in the payee or the notes, ignoring case', async () => {
		addExpenses(
			{ id: 'payee', date: '2026-03-10 09:00:00', payee: 'Corner Coffee Shop' },
			{ id: 'notes', date: '2026-03-11 09:00:00', notes: 'iced coffee' },
			{ id: 'neither', date: '2026-03-12 09:00:00', payee: 'Hardware' }
		);

		const { expenses, limitReached } = await expenseQueries.search('COFFEE');

		expect(ids(expenses).sort()).toEqual(['notes', 'payee']);
		expect(limitReached).toBe(false);
	});

	it.each([
		['%', '100%off', '100 off'],
		['_', 'a_b', 'axb'],
		['\\', String.raw`a\b`, 'ab']
	])('treats %s in the search term as a literal character', async (_char, term, lookalike) => {
		addExpenses(
			{ id: 'literal', date: '2026-03-10 09:00:00', payee: `Deal ${term}` },
			{ id: 'lookalike', date: '2026-03-11 09:00:00', payee: `Deal ${lookalike}` }
		);

		const { expenses } = await expenseQueries.search(term);

		expect(ids(expenses)).toEqual(['literal']);
	});

	it('stops at 200 rows and reports that the limit was reached', async () => {
		addExpenses(
			...Array.from({ length: 201 }, (_, index) => ({
				id: `e${index}`,
				date: '2026-03-10 09:00:00',
				payee: 'Coffee'
			}))
		);

		const { expenses, limitReached } = await expenseQueries.search('coffee');

		expect(expenses).toHaveLength(200);
		expect(limitReached).toBe(true);
	});
});

describe('expenseQueries.sumByCategoryMonth', () => {
	it('totals budget-counted expenses per category per month within the range', async () => {
		addExpenses(
			{ id: 'g1', date: '2026-01-05 09:00:00', amount: 10 },
			{ id: 'g2', date: '2026-01-20 09:00:00', amount: 15 },
			{ id: 'g3', date: '2026-02-03 09:00:00', amount: 7 },
			{ id: 'b1', date: '2026-01-08 09:00:00', amount: 40, categoryId: 'cat-business' },
			{ id: 'skipped', date: '2026-01-09 09:00:00', amount: 99, excludedFromBudget: true },
			{ id: 'outside', date: '2026-04-01 09:00:00', amount: 99 }
		);

		const totals = await expenseQueries.sumByCategoryMonth('2026-01-01', '2026-03-31');

		expect(totals).toHaveLength(3);
		expect(totals).toEqual(
			expect.arrayContaining([
				{ categoryId: 'cat-groceries', month: '01', year: '2026', total: 25 },
				{ categoryId: 'cat-groceries', month: '02', year: '2026', total: 7 },
				{ categoryId: 'cat-business', month: '01', year: '2026', total: 40 }
			])
		);
	});
});
