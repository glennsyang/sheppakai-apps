// Runs the real Income queries against an in-memory SQLite database.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { income } from '../schema';
import { createTestDb, ids, TEST_USER } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { incomeQueries } from './income';

beforeEach(() => {
	const db = createTestDb();
	state.db = db;
	db.insert(income)
		.values(
			[
				['jan-31-late', '2026-01-31 23:30:00'],
				['feb-01', '2026-02-01 08:00:00'],
				['feb-28-late', '2026-02-28 22:00:00'],
				['mar-01', '2026-03-01 00:00:00']
			].map(([id, date]) => ({ id, date, userId: TEST_USER.id, description: '', amount: 100 }))
		)
		.run();
});

describe('incomeQueries.findByDateRange', () => {
	it('includes both boundary days and returns oldest first', async () => {
		expect(ids(await incomeQueries.findByDateRange('2026-01-31', '2026-02-28'))).toEqual([
			'jan-31-late',
			'feb-01',
			'feb-28-late'
		]);
	});
});

describe('incomeQueries.findByMonth', () => {
	it('covers the whole month and nothing either side', async () => {
		expect(ids(await incomeQueries.findByMonth(2, 2026))).toEqual(['feb-01', 'feb-28-late']);
	});
});
