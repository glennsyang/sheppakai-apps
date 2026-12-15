import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

import {
	investmentAccount,
	investmentTransaction,
	security,
	user as userTable
} from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { actions, load } from './+page.server';

type LoadResult = {
	accounts: {
		id: string;
		name: string;
		type: string;
		baseCurrency: string;
		cashStart: { date: string; amount: string } | null;
		cash: string | null;
	}[];
	loadError?: string;
};

// `load` is auto-wrapped by @sentry/sveltekit, which reads `event.request` / `event.route`.
function runLoad(user = TEST_USER) {
	const event = {
		locals: { user },
		request: new Request('https://invest.example.com/accounts'),
		url: new URL('https://invest.example.com/accounts'),
		route: { id: '/(app)/accounts' }
	};
	return (load as unknown as (e: typeof event) => Promise<LoadResult>)(event);
}

async function loadAccounts(user = TEST_USER) {
	return (await runLoad(user)).accounts;
}

function post(action: keyof typeof actions, fields: Record<string, string>, user = TEST_USER) {
	return runAction(actions[action], actionEvent('/accounts', action, fields, { user }));
}

const OTHER_USER = { id: 'user-b', name: 'Bea', email: 'bea@example.com' };

beforeEach(() => {
	const db = createTestDb();
	db.insert(userTable).values(OTHER_USER).run();
	state.db = db;
});

describe('createAccount', () => {
	it('creates an Account that the page then lists with its type and currency', async () => {
		const result = await post('createAccount', {
			name: 'Questrade TFSA',
			type: 'tfsa',
			baseCurrency: 'CAD'
		});

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([
			{ name: 'Questrade TFSA', type: 'tfsa', baseCurrency: 'CAD' }
		]);
	});

	it.each([
		['type', { name: 'Margin', type: 'margin', baseCurrency: 'CAD' }],
		['baseCurrency', { name: 'Euro', type: 'other', baseCurrency: 'EUR' }],
		['name', { name: '   ', type: 'tfsa', baseCurrency: 'CAD' }]
	])('refuses a bad %s with a 400 and creates nothing', async (field, fields) => {
		const result = await post('createAccount', fields);

		expect(result.status).toBe(400);
		expect(result.data?.form.errors[field]).toBeDefined();
		expect(await loadAccounts()).toEqual([]);
	});
});

async function createAccount(name: string, user = TEST_USER) {
	await post('createAccount', { name, type: 'rrsp', baseCurrency: 'USD' }, user);
	const account = (await loadAccounts(user)).find((a) => a.name === name);
	if (!account) throw new Error(`Account ${name} was not created`);
	return account;
}

describe('load', () => {
	it('lists Accounts by name, ignoring case', async () => {
		await createAccount('Wealthsimple RRSP');
		await createAccount('questrade TFSA');

		expect((await loadAccounts()).map((a) => a.name)).toEqual([
			'questrade TFSA',
			'Wealthsimple RRSP'
		]);
	});
});

describe('updateAccount', () => {
	it('renames the Account and corrects its type and currency', async () => {
		const account = await createAccount('RRSP');

		const result = await post('updateAccount', {
			id: account.id,
			name: 'Spousal TFSA',
			type: 'tfsa',
			baseCurrency: 'CAD'
		});

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([
			{ id: account.id, name: 'Spousal TFSA', type: 'tfsa', baseCurrency: 'CAD' }
		]);
	});

	it.each([
		['type', { name: 'RRSP', type: 'margin', baseCurrency: 'USD' }],
		['baseCurrency', { name: 'RRSP', type: 'rrsp', baseCurrency: 'GBP' }],
		['name', { name: '  ', type: 'rrsp', baseCurrency: 'USD' }]
	])('refuses a bad %s with a 400 and leaves the Account alone', async (field, fields) => {
		const account = await createAccount('RRSP');

		const result = await post('updateAccount', { id: account.id, ...fields });

		expect(result.status).toBe(400);
		expect(result.data?.form.errors[field]).toBeDefined();
		expect(await loadAccounts()).toMatchObject([{ name: 'RRSP', type: 'rrsp' }]);
	});

	it("refuses another user's Account with a 404", async () => {
		const theirs = await createAccount('Their RRSP', OTHER_USER);

		const result = await post('updateAccount', {
			id: theirs.id,
			name: 'Mine now',
			type: 'tfsa',
			baseCurrency: 'CAD'
		});

		expect(result).toMatchObject({ status: 404, data: { form: { message: { type: 'error' } } } });
		expect(await loadAccounts(OTHER_USER)).toMatchObject([{ name: 'Their RRSP' }]);
	});
});

describe.each(['updateAccount', 'deleteAccount'] as const)('%s', (action) => {
	it('answers 404 for an Account id that does not exist', async () => {
		const result = await post(action, {
			id: 'no-such-account',
			name: 'Gone',
			type: 'tfsa',
			baseCurrency: 'CAD'
		});

		expect(result).toMatchObject({ status: 404, data: { form: { message: { type: 'error' } } } });
	});

	it('refuses a post with no id with a 400', async () => {
		const account = await createAccount('RRSP');

		const result = await post(action, { name: 'RRSP', type: 'rrsp', baseCurrency: 'USD' });

		expect(result.status).toBe(400);
		expect(await loadAccounts()).toMatchObject([{ id: account.id, name: 'RRSP' }]);
	});
});

describe('deleteAccount', () => {
	it('deletes the Account so the page no longer lists it', async () => {
		const keep = await createAccount('TFSA');
		const gone = await createAccount('FHSA');

		const result = await post('deleteAccount', { id: gone.id });

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([{ id: keep.id }]);
	});

	it('refuses an Account that has Transactions with a 409 and a reason, and keeps it', async () => {
		const account = await createAccount('TFSA');
		const db = state.db as ReturnType<typeof createTestDb>;
		db.insert(security)
			.values({ id: 'vti', ticker: 'VTI', market: 'US', name: 'VTI', type: 'etf', currency: 'USD' })
			.run();
		db.insert(investmentTransaction)
			.values({
				userId: TEST_USER.id,
				accountId: account.id,
				securityId: 'vti',
				type: 'buy',
				date: '2024-01-01',
				entryOrder: 1,
				quantity: '1',
				price: '1',
				fxRate: '1'
			})
			.run();

		const result = await post('deleteAccount', { id: account.id });

		expect(result).toMatchObject({ status: 409, data: { form: { message: { type: 'error' } } } });
		expect(result.data?.form.message?.text).toMatch(/transactions/i);
		expect(await loadAccounts()).toMatchObject([{ id: account.id }]);
	});

	it("refuses another user's Account with a 404 and never lists it", async () => {
		const theirs = await createAccount('Their TFSA', OTHER_USER);

		const result = await post('deleteAccount', { id: theirs.id });

		expect(result).toMatchObject({ status: 404, data: { form: { message: { type: 'error' } } } });
		expect(await loadAccounts()).toEqual([]);
		expect(await loadAccounts(OTHER_USER)).toMatchObject([{ id: theirs.id }]);
	});
});

function addBuy(accountId: string, date: string, quantity: string, price: string) {
	const db = state.db as ReturnType<typeof createTestDb>;
	db.insert(security)
		.values({
			id: 'xeqt',
			ticker: 'XEQT',
			market: 'TSX',
			name: 'XEQT',
			type: 'etf',
			currency: 'CAD'
		})
		.onConflictDoNothing()
		.run();
	db.insert(investmentTransaction)
		.values({
			userId: TEST_USER.id,
			accountId,
			securityId: 'xeqt',
			type: 'buy',
			date,
			entryOrder: 1,
			quantity,
			price,
			fxRate: '1'
		})
		.run();
}

async function tfsaCad() {
	await post('createAccount', { name: 'TFSA', type: 'tfsa', baseCurrency: 'CAD' });
	const [account] = await loadAccounts();
	if (!account) throw new Error('TFSA was not created');
	return account;
}

describe('setCashStart', () => {
	it('shows no Cash (not $0) for an Account with no cash start', async () => {
		await tfsaCad();

		expect(await loadAccounts()).toMatchObject([{ cashStart: null, cash: null }]);
	});

	it('counts Cash from the cash start: $25 from today, then a $4.50 Buy → $20.50', async () => {
		const account = await tfsaCad();
		addBuy(account.id, '2026-12-01', '10', '30');

		const result = await post('setCashStart', {
			id: account.id,
			date: '2026-12-15',
			amount: '25'
		});
		addBuy(account.id, '2026-12-15', '1', '4.5');

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([
			{ cashStart: { date: '2026-12-15', amount: '25' }, cash: '20.5' }
		]);
	});

	it('moves the cash start, dropping earlier movements from the count', async () => {
		const account = await tfsaCad();
		await post('setCashStart', { id: account.id, date: '2026-12-01', amount: '25' });
		addBuy(account.id, '2026-12-10', '1', '4.5');

		await post('setCashStart', { id: account.id, date: '2026-12-11', amount: '30' });

		expect(await loadAccounts()).toMatchObject([{ cashStart: { date: '2026-12-11' }, cash: '30' }]);
	});

	it.each([
		['date', { date: '2026-02-30', amount: '25' }],
		['amount', { date: '2026-12-15', amount: '-5' }],
		['amount', { date: '2026-12-15', amount: '' }]
	])('refuses a bad %s with a 400 and leaves no cash start', async (field, fields) => {
		const account = await tfsaCad();

		const result = await post('setCashStart', { id: account.id, ...fields });

		expect(result.status).toBe(400);
		expect(result.data?.form.errors[field]).toBeDefined();
		expect(await loadAccounts()).toMatchObject([{ cashStart: null, cash: null }]);
	});

	it("refuses another user's Account with a 404", async () => {
		const theirs = await createAccount('Their TFSA', OTHER_USER);

		const result = await post('setCashStart', { id: theirs.id, date: '2026-12-15', amount: '25' });

		expect(result).toMatchObject({ status: 404, data: { form: { message: { type: 'error' } } } });
		expect(await loadAccounts(OTHER_USER)).toMatchObject([{ cashStart: null }]);
	});
});

/** A TFSA (CAD) with $25 of Cash from 2026-12-15. */
async function tfsaWith25() {
	const account = await tfsaCad();
	await post('setCashStart', { id: account.id, date: '2026-12-15', amount: '25' });
	return account;
}

async function cashOf() {
	const [account] = await loadAccounts();
	return account?.cash;
}

/** Add cash, Remove cash or Set cash to, on the TFSA on `date`. */
function moveCash(
	accountId: string,
	type: 'deposit' | 'withdrawal' | 'cash_correction',
	date: string,
	amount: string,
	user = TEST_USER
) {
	return post('createCashTransaction', { type, date, accountId, amount, note: '' }, user);
}

describe('createCashTransaction', () => {
	it('Add cash then Set cash to: $25 → Add cash $25 → $50; Set cash to $49.98 → $49.98', async () => {
		const account = await tfsaWith25();

		const added = await moveCash(account.id, 'deposit', '2026-12-15', '25');
		expect(added).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await cashOf()).toBe('50');

		const set = await moveCash(account.id, 'cash_correction', '2026-12-16', '49.98');
		expect(set).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await cashOf()).toBe('49.98');
	});

	it('Remove cash takes it out', async () => {
		const account = await tfsaWith25();

		await moveCash(account.id, 'withdrawal', '2026-12-16', '10');

		expect(await cashOf()).toBe('15');
	});

	it('moves Cash only when dated on or after the cash start', async () => {
		const account = await tfsaWith25();

		const result = await moveCash(account.id, 'deposit', '2026-12-14', '100');

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await cashOf()).toBe('25');
	});

	it('records a Cash correction as the difference, so later Transactions still move Cash', async () => {
		const account = await tfsaWith25();
		await moveCash(account.id, 'cash_correction', '2026-12-16', '40');

		addBuy(account.id, '2026-12-17', '1', '4.5');
		expect(await cashOf()).toBe('35.5');

		// An earlier Transaction entered afterwards is left in: the correction recorded +$15.
		addBuy(account.id, '2026-12-15', '1', '5');
		expect(await cashOf()).toBe('30.5');
	});

	it('sets Cash to the typed amount counting earlier Transactions on the same date', async () => {
		const account = await tfsaWith25();
		addBuy(account.id, '2026-12-16', '1', '4.5');

		await moveCash(account.id, 'cash_correction', '2026-12-16', '0');

		expect(await cashOf()).toBe('0');
	});

	it('refuses Set cash to on an Account with no cash start, with a 409 and a reason', async () => {
		const account = await tfsaCad();

		const result = await moveCash(account.id, 'cash_correction', '2026-12-16', '10');

		expect(result).toMatchObject({ status: 409, data: { form: { message: { type: 'error' } } } });
		expect(result.data?.form.message?.text).toMatch(/cash start/);
	});

	it('refuses Set cash to dated before the cash start, with a 409', async () => {
		const account = await tfsaWith25();

		const result = await moveCash(account.id, 'cash_correction', '2026-12-14', '10');

		expect(result.status).toBe(409);
		expect(await cashOf()).toBe('25');
	});

	it.each([
		['amount', 'deposit', { amount: '0' }],
		['amount', 'withdrawal', { amount: '' }],
		['amount', 'deposit', { amount: '-5' }],
		['amount', 'cash_correction', { amount: '-5' }],
		['amount', 'deposit', { amount: '1.23456' }],
		['date', 'deposit', { date: '2026-02-30' }],
		['type', 'buy', {}]
	])('refuses a bad %s (%s) with a 400 and records nothing', async (field, type, fields) => {
		const account = await tfsaWith25();

		const result = await post('createCashTransaction', {
			type,
			date: '2026-12-16',
			accountId: account.id,
			amount: '10',
			note: '',
			...fields
		});

		expect(result.status).toBe(400);
		expect(result.data?.form.errors[field]).toBeDefined();
		expect(await cashOf()).toBe('25');
	});

	it("refuses another user's Account with a 404", async () => {
		const theirs = await createAccount('Their TFSA', OTHER_USER);

		const result = await moveCash(theirs.id, 'deposit', '2026-12-16', '10');

		expect(result.status).toBe(404);
	});
});

describe('updateAccount and Cash transactions', () => {
	it('refuses a base currency change while the Account has a Cash transaction, even with no cash start', async () => {
		const account = await tfsaWith25();
		await moveCash(account.id, 'deposit', '2026-12-16', '10000');
		await post('clearCashStart', { id: account.id });

		const result = await post('updateAccount', {
			id: account.id,
			name: 'TFSA',
			type: 'tfsa',
			baseCurrency: 'USD'
		});

		expect(result).toMatchObject({ status: 409, data: { form: { message: { type: 'error' } } } });
		expect(result.data?.form.message?.text).toMatch(/cash transactions/);
		expect(await loadAccounts()).toMatchObject([{ baseCurrency: 'CAD' }]);
	});
});

describe('clearCashStart', () => {
	it('clears the cash start, so the Account shows no Cash again', async () => {
		const account = await tfsaCad();
		await post('setCashStart', { id: account.id, date: '2026-12-15', amount: '25' });

		const result = await post('clearCashStart', { id: account.id });

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([{ cashStart: null, cash: null }]);
	});

	it("refuses another user's Account with a 404", async () => {
		const theirs = await createAccount('Their TFSA', OTHER_USER);

		const result = await post('clearCashStart', { id: theirs.id });

		expect(result).toMatchObject({ status: 404 });
	});
});

describe('updateAccount and the cash start', () => {
	it('refuses a base currency change while a cash start is set, with a 409 and a reason', async () => {
		const account = await tfsaCad();
		await post('setCashStart', { id: account.id, date: '2026-12-15', amount: '25' });

		const result = await post('updateAccount', {
			id: account.id,
			name: 'TFSA',
			type: 'tfsa',
			baseCurrency: 'USD'
		});

		expect(result).toMatchObject({ status: 409, data: { form: { message: { type: 'error' } } } });
		expect(result.data?.form.message?.text).toMatch(/clear the cash start/i);
		expect(await loadAccounts()).toMatchObject([
			{ baseCurrency: 'CAD', cashStart: { date: '2026-12-15', amount: '25' }, cash: '25' }
		]);
	});

	it('refuses a base currency change while either cash start column is still set', async () => {
		const account = await tfsaCad();
		// A half-cleared cash start (by hand, or older data): the amount is still in CAD.
		(state.db as ReturnType<typeof createTestDb>)
			.update(investmentAccount)
			.set({ cashStartAmount: '25' })
			.where(eq(investmentAccount.id, account.id))
			.run();

		const result = await post('updateAccount', {
			id: account.id,
			name: 'TFSA',
			type: 'tfsa',
			baseCurrency: 'USD'
		});

		expect(result).toMatchObject({ status: 409 });
		expect(await loadAccounts()).toMatchObject([{ baseCurrency: 'CAD' }]);
	});

	it('changes the base currency of an Account with no cash start', async () => {
		const account = await tfsaCad();

		const result = await post('updateAccount', {
			id: account.id,
			name: 'TFSA',
			type: 'tfsa',
			baseCurrency: 'USD'
		});

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([{ baseCurrency: 'USD', cashStart: null }]);
	});

	it('leaves the cash start alone when the Account is renamed', async () => {
		const account = await tfsaCad();
		await post('setCashStart', { id: account.id, date: '2026-12-15', amount: '25' });

		await post('updateAccount', {
			id: account.id,
			name: 'Wealthsimple TFSA',
			type: 'tfsa',
			baseCurrency: 'CAD'
		});

		expect(await loadAccounts()).toMatchObject([{ cashStart: { date: '2026-12-15' }, cash: '25' }]);
	});
});

describe('load', () => {
	it('shows a load error instead of failing the page when the database is unavailable', async () => {
		state.db = undefined;

		expect(await runLoad()).toMatchObject({ accounts: [], loadError: expect.any(String) });
	});
});
