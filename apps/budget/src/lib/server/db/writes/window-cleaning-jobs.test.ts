// Runs the Job write module against an in-memory SQLite database.
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { windowCleaningCustomer, windowCleaningJob } from '../schema';
import { createTestDb, TEST_USER, type TestDb } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import {
	createWindowCleaningJob,
	deleteWindowCleaningJob,
	markWindowCleaningJobInvoiced,
	updateWindowCleaningJob,
	type WindowCleaningJobInput
} from './window-cleaning-jobs';

let db: TestDb;

const input: WindowCleaningJobInput = {
	customerId: 'cust-1',
	jobDate: '2026-08-12',
	jobTime: '09:30',
	amountCharged: 120,
	tip: 15,
	durationHours: 2,
	notes: 'Back windows too'
};

function storedJob(id: string) {
	return db.select().from(windowCleaningJob).where(eq(windowCleaningJob.id, id)).get();
}

beforeEach(() => {
	db = createTestDb();
	state.db = db;
	db.insert(windowCleaningCustomer)
		.values({ id: 'cust-1', userId: TEST_USER.id, name: 'Bo', address: '1 Main', city: 'Town' })
		.run();
});

describe('createWindowCleaningJob', () => {
	it('stores the row for the user and returns it with its customer', async () => {
		const created = await createWindowCleaningJob(input, TEST_USER.id);

		const row = storedJob(created.id);
		expect(row).toMatchObject({
			userId: TEST_USER.id,
			customerId: 'cust-1',
			jobTime: '09:30',
			amountCharged: 120,
			tip: 15,
			durationHours: 2,
			notes: 'Back windows too',
			invoiceSentAt: null
		});
		expect(row?.jobDate).toMatch(/^2026-08-12 \d{2}:\d{2}:\d{2}$/);
		expect(created.customer?.name).toBe('Bo');
	});
});

describe('updateWindowCleaningJob', () => {
	it('defaults tip to 0, stores blank optional fields as null and bumps updatedAt', async () => {
		const { id } = await createWindowCleaningJob(input, TEST_USER.id);
		const later = new Date('2030-01-01T00:00:00Z');

		vi.useFakeTimers({ now: later, toFake: ['Date'] });
		try {
			await updateWindowCleaningJob(id, {
				customerId: 'cust-1',
				jobDate: '2026-03-01',
				jobTime: '',
				amountCharged: 80,
				notes: ''
			});
		} finally {
			vi.useRealTimers();
		}

		expect(storedJob(id)).toMatchObject({
			amountCharged: 80,
			tip: 0,
			jobTime: null,
			durationHours: null,
			notes: null,
			userId: TEST_USER.id,
			updatedAt: later
		});
	});
});

describe('markWindowCleaningJobInvoiced', () => {
	it('records when the invoice went out', async () => {
		const { id } = await createWindowCleaningJob(input, TEST_USER.id);
		const sentAt = new Date('2026-08-13T10:00:00Z');

		await markWindowCleaningJobInvoiced(id, sentAt);

		expect(storedJob(id)).toMatchObject({ invoiceSentAt: sentAt, updatedAt: sentAt });
	});
});

describe('deleteWindowCleaningJob', () => {
	it('removes only that Job', async () => {
		const keep = await createWindowCleaningJob(input, TEST_USER.id);
		const drop = await createWindowCleaningJob(input, TEST_USER.id);

		await deleteWindowCleaningJob(drop.id);

		expect(storedJob(drop.id)).toBeUndefined();
		expect(storedJob(keep.id)).toBeDefined();
	});
});
