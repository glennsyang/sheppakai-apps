// Runs the Income write module against an in-memory SQLite database.
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { income } from '../schema';
import { createTestDb, TEST_USER, type TestDb } from '../test-db';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import { createIncome, deleteIncome, type IncomeInput, updateIncome } from './income';

let db: TestDb;

const input: IncomeInput = {
	name: 'Salary',
	description: 'March pay',
	date: '2026-03-15',
	amount: 2500
};

function storedIncome(id: string) {
	return db.select().from(income).where(eq(income.id, id)).get();
}

beforeEach(() => {
	db = createTestDb();
	state.db = db;
});

describe('createIncome', () => {
	it('stores the row for the user with a local timestamp on the chosen date and returns it', async () => {
		const created = await createIncome(input, TEST_USER.id);

		const row = storedIncome(created.id);
		expect(row).toMatchObject({ userId: TEST_USER.id, name: 'Salary', amount: 2500 });
		expect(row?.date).toMatch(/^2026-03-15 \d{2}:\d{2}:\d{2}$/);
		expect(created.id).toBe(row?.id);
	});
});

describe('updateIncome', () => {
	it('overwrites the fields, bumps updatedAt and keeps the owner', async () => {
		const { id } = await createIncome(input, TEST_USER.id);
		const later = new Date('2030-01-01T00:00:00Z');

		vi.useFakeTimers({ now: later, toFake: ['Date'] });
		try {
			await updateIncome(id, { ...input, amount: 2600, date: '2026-04-01' });
		} finally {
			vi.useRealTimers();
		}

		const row = storedIncome(id);
		expect(row).toMatchObject({ amount: 2600, userId: TEST_USER.id, updatedAt: later });
		expect(row?.date).toMatch(/^2026-04-01 /);
	});
});

describe('deleteIncome', () => {
	it('removes only that Income', async () => {
		const keep = await createIncome(input, TEST_USER.id);
		const drop = await createIncome(input, TEST_USER.id);

		await deleteIncome(drop.id);

		expect(storedIncome(drop.id)).toBeUndefined();
		expect(storedIncome(keep.id)).toBeDefined();
	});
});
