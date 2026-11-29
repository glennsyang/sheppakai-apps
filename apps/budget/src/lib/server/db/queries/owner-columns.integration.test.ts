// Page loads serialize each record's owner (`user`) to the browser, so the query objects must
// select only the owner's id and name, never the whole user row (GHSA-85gf-p2pm-vh7r). Runs the
// real queries against an in-memory SQLite database so the selected columns are what Drizzle
// actually returns, not what a mock was told to return.
import { fileURLToPath } from 'node:url';

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as schema from '../schema';

const state = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('../index', () => ({ getDb: () => state.db }));

import { budgetQueries } from './budgets';
import { contributionQueries } from './contributions';
import { expenseQueries } from './expenses';
import { recurringBillQueries } from './recurring-bills';
import { savingsAccountQueries } from './savings-accounts';
import { savingsGoalQueries } from './savings-goals';
import { windowCleaningCustomerQueries } from './windowCleaningCustomers';
import { windowCleaningJobQueries } from './windowCleaningJobs';

const PAGE_OWNER_KEYS = ['id', 'name'];
const ADMIN_OWNER_KEYS = ['email', 'id', 'name'];

const NOW = new Date('2026-03-15T12:00:00Z');
const MONTH_KEY = '2026-03';

function ownerKeys(rows: { user: object }[]): string[][] {
	return rows.map((row) => Object.keys(row.user).sort());
}

beforeEach(() => {
	const db = drizzle(new Database(':memory:'), { schema });
	migrate(db, { migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)) });
	state.db = db;

	db.insert(schema.user)
		.values({
			id: 'user-a',
			name: 'Ada',
			email: 'ada@example.com',
			emailVerified: true,
			role: 'admin'
		})
		.run();
	db.insert(schema.category).values({ id: 'cat-1', name: 'Groceries', description: '' }).run();
	db.insert(schema.expense)
		.values({
			id: 'exp-1',
			userId: 'user-a',
			categoryId: 'cat-1',
			amount: 10,
			payee: 'Store',
			notes: '',
			date: '2026-03-10'
		})
		.run();
	db.insert(schema.budget)
		.values({
			id: 'bud-1',
			userId: 'user-a',
			categoryId: 'cat-1',
			amount: 100,
			month: '03',
			year: '2026'
		})
		.run();
	db.insert(schema.savingsAccount)
		.values({ id: 'acct-1', userId: 'user-a', title: 'Rainy day', amount: 500 })
		.run();
	db.insert(schema.savingsGoal)
		.values([
			{ id: 'goal-1', userId: 'user-a', name: 'Trip', targetAmount: 1000 },
			{ id: 'goal-2', userId: 'user-a', name: 'Old', targetAmount: 50, status: 'archived' }
		])
		.run();
	db.insert(schema.contribution)
		.values({ id: 'con-1', userId: 'user-a', goalId: 'goal-1', amount: 25, date: '2026-03-01' })
		.run();
	db.insert(schema.windowCleaningCustomer)
		.values([
			{ id: 'cust-1', userId: 'user-a', name: 'Bo', address: '1 Main', city: 'Town' },
			{
				id: 'cust-2',
				userId: 'user-a',
				name: 'Cy',
				address: '2 Main',
				city: 'Town',
				deletedAt: NOW,
				deletedBy: 'user-a'
			}
		])
		.run();
	db.insert(schema.windowCleaningJob)
		.values({
			id: 'job-1',
			userId: 'user-a',
			customerId: 'cust-1',
			jobDate: '2026-03-05',
			amountCharged: 80
		})
		.run();
	db.insert(schema.recurringBill)
		.values({
			id: 'bill-1',
			userId: 'user-a',
			merchant: 'Hydro',
			description: '',
			cadence: 'Monthly',
			amount: 60
		})
		.run();
	db.insert(schema.billPrice)
		.values({
			recurringBillId: 'bill-1',
			amount: 60,
			cadence: 'Monthly',
			effectiveFrom: '2026-01'
		})
		.run();
});

describe('page queries load only the owner id and name', () => {
	it.each([
		['expenses', () => expenseQueries.findAll()],
		['budgets', () => budgetQueries.findAll()],
		['contributions', () => contributionQueries.findAll()],
		['savings accounts', () => savingsAccountQueries.findAll()],
		['savings goals', () => savingsGoalQueries.findAll()],
		['window cleaning customers', () => windowCleaningCustomerQueries.findAll()],
		['window cleaning jobs', () => windowCleaningJobQueries.findAll()],
		['active recurring bills', () => recurringBillQueries.findActive(NOW)],
		['recurring bills for a past month', () => recurringBillQueries.findForMonth('2026-02', NOW)]
	])('%s', async (_name, load) => {
		const rows = await load();

		expect(rows.length).toBeGreaterThan(0);
		for (const keys of ownerKeys(rows)) expect(keys).toEqual(PAGE_OWNER_KEYS);
	});

	it('findById rows too', async () => {
		const rows = [
			await expenseQueries.findById('exp-1'),
			await windowCleaningCustomerQueries.findById('cust-1'),
			await recurringBillQueries.findActiveById('bill-1', NOW)
		];

		for (const row of rows) expect(Object.keys(row?.user ?? {}).sort()).toEqual(PAGE_OWNER_KEYS);
	});

	it('the bill history rows nest the same trimmed owner', async () => {
		const history = await recurringBillQueries.findHistory(MONTH_KEY, MONTH_KEY);

		expect(ownerKeys(history.map((price) => price.recurringBill))).toEqual([PAGE_OWNER_KEYS]);
	});
});

describe('admin queries add only the owner email', () => {
	it.each([
		['archived goals', () => savingsGoalQueries.findArchived()],
		['deleted customers', () => windowCleaningCustomerQueries.findDeleted()]
	])('%s', async (_name, load) => {
		const rows = await load();

		expect(rows.length).toBeGreaterThan(0);
		for (const keys of ownerKeys(rows)) expect(keys).toEqual(ADMIN_OWNER_KEYS);
	});
});
