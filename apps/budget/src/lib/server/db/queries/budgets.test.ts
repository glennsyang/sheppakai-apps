// Runs the real Budget queries against an in-memory SQLite database.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { budget } from '../schema';
import { createTestDb, ids, TEST_USER } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { budgetQueries } from './budgets';

function addBudget(id: string, month: string, year: string, categoryId = 'cat-groceries') {
	const db = state.db as ReturnType<typeof createTestDb>;
	db.insert(budget)
		.values({ id, userId: TEST_USER.id, categoryId, amount: 100, month, year })
		.run();
}

beforeEach(() => {
	state.db = createTestDb();
	addBudget('dec-2025', '12', '2025');
	addBudget('mar-2026', '03', '2026');
	addBudget('mar-2026-business', '03', '2026', 'cat-business');
	addBudget('nov-2026', '11', '2026');
});

describe('budgetQueries.findByMonthYear', () => {
	it('matches a single-digit month against the zero-padded stored month', async () => {
		expect(ids(await budgetQueries.findByMonthYear(3, 2026)).sort()).toEqual([
			'mar-2026',
			'mar-2026-business'
		]);
	});

	it('matches a two-digit month', async () => {
		expect(ids(await budgetQueries.findByMonthYear(12, 2025))).toEqual(['dec-2025']);
	});

	it('loads the category with each row', async () => {
		const [row] = await budgetQueries.findByMonthYear(11, 2026);

		expect(row.category?.name).toBe('Groceries');
	});
});

describe('budgetQueries.findByYear', () => {
	it('returns every budget in the year', async () => {
		expect(ids(await budgetQueries.findByYear(2026)).sort()).toEqual([
			'mar-2026',
			'mar-2026-business',
			'nov-2026'
		]);
	});
});

describe('budgetQueries.findByCategoryAndMonth', () => {
	it('returns only the budget for that category and month', async () => {
		expect(ids(await budgetQueries.findByCategoryAndMonth('cat-business', 3, 2026))).toEqual([
			'mar-2026-business'
		]);
	});
});

describe('budgetQueries.findHistory', () => {
	it('includes both end months, spans the year boundary and orders oldest first', async () => {
		const rows = await budgetQueries.findHistory(
			{ month: '12', year: '2025' },
			{ month: '03', year: '2026' }
		);

		expect(ids(rows).slice(0, 1)).toEqual(['dec-2025']);
		expect(ids(rows).slice(1).sort()).toEqual(['mar-2026', 'mar-2026-business']);
	});

	it('leaves out months after the end of the range', async () => {
		const rows = await budgetQueries.findHistory(
			{ month: '01', year: '2026' },
			{ month: '10', year: '2026' }
		);

		expect(ids(rows)).not.toContain('nov-2026');
		expect(ids(rows)).not.toContain('dec-2025');
	});
});
