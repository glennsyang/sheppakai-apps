import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown, scopes: [] as string[] }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/api/require-api-key.js', () => ({
	requireApiKey: async (_request: Request, scope: string) =>
		state.scopes.includes(scope)
			? { ok: true, userId: 'user-a', apiKeyId: 'key-1' }
			: { ok: false, status: 403, code: 'forbidden', message: `Missing scope ${scope}` }
}));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

import { API_SCOPES } from '#lib/api-scopes.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, ids, TEST_USER, type TestDb } from '#lib/server/db/test-db.js';

import { GET as listBudgets } from './budgets/+server';
import { GET as listCategories } from './categories/+server';
import { GET as listIncome, POST as createIncome } from './income/+server';
import { POST as createContribution } from './savings/goals/[id]/contributions/+server';
import { GET as listCustomers, POST as createCustomer } from './window-cleaning/customers/+server';
import { PATCH as updateCustomer } from './window-cleaning/customers/[id]/+server';

// Tuesday 1:00 PM in Vancouver.
const NOW = new Date('2026-11-24T20:00:00Z');
const PARTNER = { id: 'user-b', name: 'Bea', email: 'bea@example.com' };

type Handler = (event: never) => Response | Promise<Response>;
type Sent = { id?: string; body?: unknown; query?: string };

async function send(handler: Handler, { id, body, query = '' }: Sent = {}) {
	const url = new URL(`https://budget.example.com/api/v1/x${query}`);
	const init = body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) };
	const response = await handler({ request: new Request(url, init), url, params: { id } } as never);
	const text = await response.text();
	const { data, error } = JSON.parse(text);
	return { status: response.status, data, error, text };
}

const db = () => state.db as TestDb;

function seed() {
	state.db = createTestDb();
	db().insert(schema.user).values(PARTNER).run();
	db()
		.insert(schema.income)
		.values([
			{
				id: 'oct',
				userId: TEST_USER.id,
				name: 'Pay',
				description: 'October',
				amount: 1000,
				date: '2026-10-31 23:30:00'
			},
			{
				id: 'nov-1',
				userId: PARTNER.id,
				name: 'Pay',
				description: 'Early',
				amount: 2000,
				date: '2026-11-01 08:00:00'
			},
			{
				id: 'nov-30',
				userId: TEST_USER.id,
				name: 'Pay',
				description: 'Late',
				amount: 3000.55,
				date: '2026-11-30 22:00:00'
			}
		])
		.run();
	const budget = { userId: TEST_USER.id, categoryId: 'cat-groceries', amount: 600 };
	db()
		.insert(schema.budget)
		.values([
			{ ...budget, id: 'sep-26', month: '09', year: '2026' },
			{ ...budget, id: 'nov-26', month: '11', year: '2026', userId: PARTNER.id },
			{ ...budget, id: 'nov-25', month: '11', year: '2025' }
		])
		.run();
	const goal = { userId: PARTNER.id, targetAmount: 100, targetDate: '2027-06-01' };
	db()
		.insert(schema.savingsGoal)
		.values([
			{ ...goal, id: 'trip', name: 'Trip' },
			{ ...goal, id: 'old', name: 'Old', status: 'archived' }
		])
		.run();
	const customer = { userId: PARTNER.id, address: '1 Main St', city: 'Vancouver' };
	db()
		.insert(schema.windowCleaningCustomer)
		.values([
			{ ...customer, id: 'pat', name: 'Pat', notes: 'Dog in yard', recleanIntervalDays: 30 },
			{ ...customer, id: 'gone', name: 'Gone', deletedAt: NOW, deletedBy: PARTNER.id }
		])
		.run();
	db()
		.insert(schema.windowCleaningJob)
		.values({
			id: 'job',
			customerId: 'pat',
			userId: PARTNER.id,
			jobDate: '2026-10-01 10:00:00',
			amountCharged: 100,
			tip: 20
		})
		.run();
}

const auditTrail = () =>
	db()
		.select({
			userId: schema.apiAuditLog.userId,
			apiKeyId: schema.apiAuditLog.apiKeyId,
			method: schema.apiAuditLog.method,
			action: schema.apiAuditLog.action,
			statusCode: schema.apiAuditLog.statusCode
		})
		.from(schema.apiAuditLog)
		.all();

const audited = (method: string, action: string, statusCode: number) => [
	{ userId: TEST_USER.id, apiKeyId: 'key-1', method, action, statusCode }
];

beforeEach(() => {
	vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
	seed();
	state.scopes = [...API_SCOPES];
});

afterEach(() => vi.useRealTimers());

const pay = { name: 'Bonus', description: 'Year end', date: '2026-11-20', amount: 1234.56 };
const jane = { name: 'Jane', address: '2 Main St', city: 'Burnaby' };
const saved = { amount: 40.25, date: '2026-11-20' };

const READS: [name: string, handler: Handler, scope: string, sent?: Sent][] = [
	['income', listIncome, 'income:read'],
	['budgets', listBudgets, 'budgets:read', { query: '?year=2026' }],
	['categories', listCategories, 'categories:read'],
	['customers', listCustomers, 'windowCleaningCustomers:read']
];

const WRITES: [name: string, handler: Handler, method: string, scope: string, sent: Sent][] = [
	['add income', createIncome, 'POST', 'income:write', { body: pay }],
	[
		'add a contribution',
		createContribution,
		'POST',
		'contributions:write',
		{ id: 'trip', body: saved }
	],
	['add a customer', createCustomer, 'POST', 'windowCleaningCustomers:write', { body: jane }],
	[
		'edit a customer',
		updateCustomer,
		'PATCH',
		'windowCleaningCustomers:write',
		{ id: 'pat', body: jane }
	]
];

describe('every route', () => {
	it.each([
		...READS,
		...WRITES.map(([name, handler, , scope, sent]): (typeof READS)[number] => [
			name,
			handler,
			scope,
			sent
		])
	])('%s needs its own scope', async (_name, handler, scope, sent) => {
		state.scopes = API_SCOPES.filter((granted) => granted !== scope);
		expect((await send(handler, sent)).status).toBe(403);
		expect(auditTrail()).toEqual([]);

		state.scopes = [scope];
		expect((await send(handler, sent)).status).toBeLessThan(300);
	});

	it.each(READS)(
		'%s answers a database failure with a generic 500',
		async (_n, handler, _s, sent) => {
			state.db = undefined;
			const { status, error } = await send(handler, sent);
			expect(status).toBe(500);
			expect(error).toEqual({
				code: 'internal_error',
				message: expect.stringMatching(/^Failed to load/)
			});
		}
	);

	it.each(WRITES)(
		'%s is recorded in the audit log',
		async (_name, handler, method, scope, sent) => {
			const { status } = await send(handler, sent);
			expect(auditTrail()).toEqual(audited(method, scope, status));
		}
	);

	it.each(WRITES)(
		'%s refuses an invalid body, saving nothing',
		async (_n, handler, _m, _s, sent) => {
			expect(await send(handler, { ...sent, body: {} })).toMatchObject({
				status: 400,
				error: { code: 'validation_failed' }
			});
			expect(auditTrail()).toEqual([]);
		}
	);

	it.each(READS.filter(([name]) => name !== 'categories'))(
		"%s never shows the owner's email",
		async (_name, handler, _scope, sent) => {
			expect((await send(handler, sent)).text).not.toContain('@example.com');
		}
	);
});

describe('income', () => {
	it("lists the household's income for a month or an inclusive date range", async () => {
		expect(ids((await send(listIncome, { query: '?month=11&year=2026' })).data)).toEqual([
			'nov-1',
			'nov-30'
		]);
		expect(
			ids((await send(listIncome, { query: '?startDate=2026-10-31&endDate=2026-11-01' })).data)
		).toEqual(['oct', 'nov-1']);
	});

	it('lists a whole year and nothing either side', async () => {
		const entry = { userId: TEST_USER.id, description: '', amount: 1 };
		db()
			.insert(schema.income)
			.values([
				{ ...entry, id: 'dec-25', date: '2025-12-31 23:59:59' },
				{ ...entry, id: 'jan-26', date: '2026-01-01 00:00:00' },
				{ ...entry, id: 'dec-26', date: '2026-12-31 23:59:59' },
				{ ...entry, id: 'jan-27', date: '2027-01-01 00:00:00' }
			])
			.run();

		expect(ids((await send(listIncome, { query: '?year=2026' })).data)).toEqual([
			'jan-26',
			'oct',
			'nov-1',
			'nov-30',
			'dec-26'
		]);
	});

	it('keeps the newest entries when it caps a list without a period', async () => {
		expect(ids((await send(listIncome)).data)).toEqual(['nov-30', 'nov-1', 'oct']);
		expect(ids((await send(listIncome, { query: '?limit=2' })).data)).toEqual(['nov-30', 'nov-1']);
	});

	it.each(['?month=11', '?startDate=2026-11-01', '?month=13&year=2026'])(
		'refuses %s',
		async (query) => {
			expect((await send(listIncome, { query })).status).toBe(400);
		}
	);

	it('saves the exact amount for the key owner, whatever userId the body sends', async () => {
		const { status, data } = await send(createIncome, { body: { ...pay, userId: PARTNER.id } });

		expect(status).toBe(201);
		expect(
			db()
				.select()
				.from(schema.income)
				.all()
				.find((row) => row.id === data.id)
		).toMatchObject({ ...pay, date: '2026-11-20 13:00:00', userId: TEST_USER.id });
	});

	it.each([0, -5, '10'])('refuses an amount of %j', async (amount) => {
		expect((await send(createIncome, { body: { ...pay, amount } })).status).toBe(400);
	});
});

describe('budgets', () => {
	it('lists a year, or one month of it, with each category', async () => {
		expect(ids((await send(listBudgets, { query: '?year=2026' })).data)).toEqual([
			'sep-26',
			'nov-26'
		]);
		const { data } = await send(listBudgets, { query: '?year=2026&month=9' });
		expect(data).toMatchObject([
			{ id: 'sep-26', amount: 600, category: { id: 'cat-groceries', name: 'Groceries' } }
		]);
	});

	it.each(['', '?month=11'])('needs a year: %j', async (query) => {
		expect((await send(listBudgets, { query })).status).toBe(400);
	});
});

it('lists every category', async () => {
	expect(ids((await send(listCategories)).data).toSorted()).toEqual([
		'cat-business',
		'cat-groceries'
	]);
});

describe('savings contributions', () => {
	const stored = () => db().select().from(schema.contribution).all();

	it("adds to the partner's goal as the key owner, and completes it at its target", async () => {
		const first = await send(createContribution, {
			id: 'trip',
			body: { ...saved, goalId: 'old', userId: PARTNER.id }
		});
		expect(first).toMatchObject({
			status: 201,
			data: { goalId: 'trip', amount: 40.25, goal: { id: 'trip', status: 'active' } }
		});
		expect(stored()).toMatchObject([{ goalId: 'trip', amount: 40.25, userId: TEST_USER.id }]);

		const last = await send(createContribution, { id: 'trip', body: { ...saved, amount: 59.75 } });
		expect(last.data.goal.status).toBe('completed');
	});

	it.each([
		['a goal that does not exist', 'nope', 404],
		['an archived goal', 'old', 409]
	])('refuses %s, and records the attempt', async (_name, id, status) => {
		expect((await send(createContribution, { id, body: saved })).status).toBe(status);
		expect(stored()).toEqual([]);
		expect(auditTrail()).toEqual(audited('POST', 'contributions:write', status));
	});
});

describe('window cleaning customers', () => {
	const stored = (id: string) =>
		db()
			.select()
			.from(schema.windowCleaningCustomer)
			.all()
			.find((row) => row.id === id);

	it('lists active customers with their totals, without their jobs', async () => {
		const { data } = await send(listCustomers);

		expect(data).toMatchObject([{ id: 'pat', totalEarned: 120, overdue: true }]);
		expect(data[0]).not.toHaveProperty('jobs');
	});

	it('adds a customer for the key owner', async () => {
		const { status, data } = await send(createCustomer, {
			body: { ...jane, userId: PARTNER.id }
		});
		expect(status).toBe(201);
		expect(stored(data.id)).toMatchObject({ ...jane, notes: null, userId: TEST_USER.id });
	});

	it('replaces the details, clearing what is left out, and keeps who added the customer', async () => {
		expect((await send(updateCustomer, { id: 'pat', body: jane })).status).toBe(200);
		expect(stored('pat')).toMatchObject({
			...jane,
			notes: null,
			recleanIntervalDays: null,
			userId: PARTNER.id
		});
	});

	it.each(['gone', 'nope'])('refuses to edit customer %s', async (id) => {
		const before = stored(id);
		expect(await send(updateCustomer, { id, body: jane })).toMatchObject({
			status: 404,
			error: { code: 'not_found' }
		});
		expect(stored(id)).toEqual(before);
		expect(auditTrail()).toEqual(audited('PATCH', 'windowCleaningCustomers:write', 404));
	});
});
