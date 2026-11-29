// Runs the real Customer queries against an in-memory SQLite database. Owner columns are checked
// in owner-columns.integration.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { windowCleaningCustomer } from '../schema';
import { createTestDb, ids, TEST_USER } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { windowCleaningCustomerQueries } from './windowCleaningCustomers';

function customer(id: string, name: string, deletedAt?: Date) {
	return {
		id,
		name,
		userId: TEST_USER.id,
		address: '1 Main',
		city: 'Town',
		...(deletedAt && { deletedAt, deletedBy: TEST_USER.id })
	};
}

beforeEach(() => {
	const db = createTestDb();
	state.db = db;
	db.insert(windowCleaningCustomer)
		.values([
			customer('alice', 'Alice'),
			customer('bob', 'Bob'),
			customer('gone-early', 'Cy', new Date('2026-01-01T00:00:00Z')),
			customer('gone-late', 'Di', new Date('2026-02-01T00:00:00Z'))
		])
		.run();
});

describe('windowCleaningCustomerQueries.findAll', () => {
	it('returns only customers that are not deleted', async () => {
		expect(ids(await windowCleaningCustomerQueries.findAll())).toEqual(['bob', 'alice']);
	});
});

describe('windowCleaningCustomerQueries.findDeleted', () => {
	it('returns only deleted customers, most recently deleted first', async () => {
		expect(ids(await windowCleaningCustomerQueries.findDeleted())).toEqual([
			'gone-late',
			'gone-early'
		]);
	});
});

describe('windowCleaningCustomerQueries.findById', () => {
	it('finds an active customer', async () => {
		expect((await windowCleaningCustomerQueries.findById('alice'))?.name).toBe('Alice');
	});

	it('does not find a deleted customer', async () => {
		expect(await windowCleaningCustomerQueries.findById('gone-early')).toBeUndefined();
	});
});
