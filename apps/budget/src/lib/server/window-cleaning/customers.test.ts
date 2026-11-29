// Runs the Customer module against an in-memory SQLite database, so the Deleted Customer guard and
// the soft-delete markers are checked against what is actually stored.
import { ApiWriteError } from '@sheppakai/shared/api-write';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { windowCleaningCustomer, windowCleaningJob } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER, type TestDb } from '#lib/server/db/test-db.js';
import type { WindowCleaningJob } from '#lib/types.js';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import {
	addJob,
	create,
	dueCustomers,
	listWithStatus,
	restore,
	revenueSummary,
	softDelete,
	update
} from './customers';

let db: TestDb;

const input = { name: 'Jane Doe', address: '123 Main St', city: 'Vancouver' };

function addCustomer(id: string, name: string, recleanIntervalDays: number | null = null) {
	db.insert(windowCleaningCustomer)
		.values({
			id,
			name,
			recleanIntervalDays,
			userId: TEST_USER.id,
			address: '1 Main',
			city: 'Town'
		})
		.run();
}

function addStoredJob(customerId: string, jobDate: string, amountCharged = 100, tip = 0) {
	db.insert(windowCleaningJob)
		.values({
			id: `${customerId}-${jobDate}`,
			customerId,
			jobDate,
			amountCharged,
			tip,
			durationHours: 2,
			userId: TEST_USER.id
		})
		.run();
}

function storedCustomer(id: string) {
	return db.select().from(windowCleaningCustomer).where(eq(windowCleaningCustomer.id, id)).get();
}

function jobCount() {
	return db.select().from(windowCleaningJob).all().length;
}

beforeEach(() => {
	db = createTestDb();
	state.db = db;
});

describe('listWithStatus', () => {
	it('adds Revenue, last Job date and Overdue Customer status per active customer', async () => {
		addCustomer('a', 'Overdue', 30);
		addCustomer('b', 'Not yet due', 90);
		addCustomer('c', 'No jobs');
		addCustomer('gone', 'Deleted');
		addStoredJob('a', '2026-09-01 10:00:00', 100, 20);
		addStoredJob('a', '2026-10-01 10:00:00', 100, 0);
		addStoredJob('b', '2026-11-01 10:00:00', 80, 5);
		addStoredJob('gone', '2026-11-02 10:00:00', 50, 0);
		await softDelete('gone', TEST_USER.id);

		const { customers, jobs } = await listWithStatus('2026-11-24');
		const byId = new Map(customers.map((customer) => [customer.id, customer]));

		expect([...byId.keys()].sort()).toEqual(['a', 'b', 'c']);
		expect(byId.get('a')).toMatchObject({
			totalEarned: 220,
			lastJobDate: '2026-10-01 10:00:00',
			overdue: true
		});
		expect(byId.get('a')?.jobs).toHaveLength(2);
		expect(byId.get('b')).toMatchObject({ totalEarned: 85, overdue: false });
		expect(byId.get('c')).toMatchObject({ reclean: null, overdue: false, lastJobDate: null });
		// Deleted Customers' Jobs still count towards Revenue totals
		expect(jobs).toHaveLength(4);
	});
});

describe('dueCustomers', () => {
	it('keeps customers within 14 days of due, most overdue first', () => {
		const withReclean = (id: string, overdueDays: number | null) =>
			({
				id,
				reclean: overdueDays === null ? null : { intervalDays: 30, dueDate: '', overdueDays }
			}) as never;

		const due = dueCustomers([
			withReclean('soon', -10),
			withReclean('far', -20),
			withReclean('late', 5),
			withReclean('none', null)
		]);

		expect(due.map((c: { id: string }) => c.id)).toEqual(['late', 'soon']);
	});
});

describe('revenueSummary', () => {
	it('totals Revenue for this month, this year and last year', () => {
		const job = (jobDate: string, amountCharged: number, tip: number) =>
			({ customerId: 'a', jobDate, amountCharged, tip, durationHours: 2 }) as WindowCleaningJob;

		const summary = revenueSummary(
			[
				job('2026-11-03 10:00:00', 100, 10),
				job('2026-02-01 10:00:00', 50, 0),
				job('2025-06-01 10:00:00', 70, 5)
			],
			'2026-11-24'
		);

		expect(summary).toMatchObject({
			currentYear: 2026,
			jobsThisMonthCount: 1,
			earnedThisMonth: 110,
			earnedThisYear: 160,
			earnedLastYear: 75
		});
		expect(summary.revenueByMonth[10]).toEqual({ month: 'November', earned: 110 });
	});
});

describe('Deleted Customer guard', () => {
	const jobInput = { customerId: 'cust-1', jobDate: '2026-11-01', amountCharged: 100 };
	const writes = [
		['update', () => update('cust-1', { ...input, name: 'Changed' })],
		['softDelete', () => softDelete('cust-1', TEST_USER.id)],
		['addJob', () => addJob(jobInput, TEST_USER.id)]
	] as const;

	it.each(writes)('%s refuses a Deleted Customer and writes nothing', async (_name, write) => {
		addCustomer('cust-1', 'Bo');
		await softDelete('cust-1', TEST_USER.id);
		const before = storedCustomer('cust-1');

		await expect(write()).rejects.toEqual(
			new ApiWriteError('not_found', 'This customer has been deleted.', 404)
		);
		expect(storedCustomer('cust-1')).toEqual(before);
		expect(jobCount()).toBe(0);
	});

	it.each(writes)('%s refuses a missing customer', async (_name, write) => {
		await expect(write()).rejects.toEqual(
			new ApiWriteError('not_found', 'Customer not found.', 404)
		);
		expect(jobCount()).toBe(0);
	});
});

describe('writes to an active customer', () => {
	it('create stores blank optional fields as null and returns the customer', async () => {
		const created = await create({ ...input, unitNumber: '' }, TEST_USER.id);

		expect(storedCustomer(created.id)).toMatchObject({
			name: 'Jane Doe',
			userId: TEST_USER.id,
			unitNumber: null,
			deletedAt: null
		});
		expect(created.name).toBe('Jane Doe');
	});

	it('update overwrites the fields and returns the updated customer', async () => {
		const { id } = await create(input, TEST_USER.id);

		const updated = await update(id, { ...input, name: 'Janet', recleanIntervalDays: 60 });

		expect(updated).toMatchObject({ name: 'Janet', recleanIntervalDays: 60 });
		expect(storedCustomer(id)?.name).toBe('Janet');
	});

	it('softDelete stamps who deleted the customer and when, and restore clears it', async () => {
		const { id } = await create(input, TEST_USER.id);

		await softDelete(id, TEST_USER.id);
		const deleted = storedCustomer(id);
		expect(deleted?.deletedAt).toBeInstanceOf(Date);
		expect(deleted?.deletedBy).toBe(TEST_USER.id);
		expect(deleted?.updatedAt).toEqual(deleted?.deletedAt);

		await restore(id);
		expect(storedCustomer(id)).toMatchObject({ deletedAt: null, deletedBy: null });
	});

	it('addJob stores the Job for the customer', async () => {
		const { id } = await create(input, TEST_USER.id);

		const job = await addJob(
			{ customerId: id, jobDate: '2026-11-01', amountCharged: 100 },
			TEST_USER.id
		);

		expect(job.customer?.id).toBe(id);
		expect(jobCount()).toBe(1);
	});
});
