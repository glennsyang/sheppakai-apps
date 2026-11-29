// Runs the real Job queries against an in-memory SQLite database.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { windowCleaningCustomer, windowCleaningJob } from '../schema';
import { createTestDb, ids, TEST_USER } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { windowCleaningJobQueries } from './windowCleaningJobs';

beforeEach(() => {
	const db = createTestDb();
	state.db = db;
	db.insert(windowCleaningCustomer)
		.values(
			['alice', 'bob'].map((id) => ({
				id,
				name: id,
				userId: TEST_USER.id,
				address: '1 Main',
				city: 'Town'
			}))
		)
		.run();
	db.insert(windowCleaningJob)
		.values(
			[
				['dec-31', '2025-12-31 18:00:00', 'alice'],
				['jan-01', '2026-01-01 08:00:00', 'bob'],
				['feb-28', '2026-02-28 19:00:00', 'alice'],
				['mar-01', '2026-03-01 00:00:00', 'alice'],
				['dec-31-2026', '2026-12-31 21:00:00', 'bob']
			].map(([id, jobDate, customerId]) => ({
				id,
				jobDate,
				customerId,
				userId: TEST_USER.id,
				amountCharged: 80
			}))
		)
		.run();
});

describe('windowCleaningJobQueries.findAll', () => {
	it('returns every job, newest first, with its customer', async () => {
		const rows = await windowCleaningJobQueries.findAll();

		expect(ids(rows)).toEqual(['dec-31-2026', 'mar-01', 'feb-28', 'jan-01', 'dec-31']);
		expect(rows[0].customer?.name).toBe('bob');
	});
});

describe('windowCleaningJobQueries.findByCustomer', () => {
	it("returns only that customer's jobs", async () => {
		expect(ids(await windowCleaningJobQueries.findByCustomer('bob'))).toEqual([
			'dec-31-2026',
			'jan-01'
		]);
	});
});

describe('windowCleaningJobQueries.findByMonth', () => {
	it('covers the whole month and nothing either side', async () => {
		expect(ids(await windowCleaningJobQueries.findByMonth(2, 2026))).toEqual(['feb-28']);
	});
});

describe('windowCleaningJobQueries.findByYear', () => {
	it('covers 1 January to the evening of 31 December', async () => {
		expect(ids(await windowCleaningJobQueries.findByYear(2026))).toEqual([
			'dec-31-2026',
			'mar-01',
			'feb-28',
			'jan-01'
		]);
	});

	it.each([0, -1, 10_000])('rejects the invalid year %i', async (year) => {
		await expect(windowCleaningJobQueries.findByYear(year)).rejects.toThrow('Invalid year');
	});
});
