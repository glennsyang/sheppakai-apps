import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
	db: undefined as unknown,
	maxTracked: 6,
	search: undefined as unknown
}));
const requireApiKey = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/app-settings.js', () => ({ maxTrackedSecurities: () => state.maxTracked }));
vi.mock('#lib/server/market-data/index.js', () => ({
	getMarketData: () => ({ search: async () => state.search, callsLeft: async () => 17 })
}));
vi.mock('#lib/server/daily-update.js', () => ({
	backfillNewSecurity: vi.fn<() => Promise<void>>(() => Promise.resolve())
}));
vi.mock('#lib/server/api/require-api-key.js', () => ({ requireApiKey }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

import { backfillNewSecurity } from '#lib/server/daily-update.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { POST as createAccount } from './accounts/+server';
import { DELETE as deleteAccount, PATCH as updateAccount } from './accounts/[id]/+server';
import { DELETE as clearCashStart, PUT as setCashStart } from './accounts/[id]/cash-start/+server';
import { POST as createAlert } from './alerts/+server';
import { DELETE as deleteAlert } from './alerts/[id]/+server';
import { POST as rearmAlert } from './alerts/[id]/rearm/+server';
import { POST as createSecurity } from './securities/+server';
import { GET as searchSecurities } from './securities/search/+server';
import { POST as createSplit } from './splits/+server';
import { DELETE as deleteSplit, PATCH as updateSplit } from './splits/[id]/+server';
import { POST as acceptSplit } from './splits/[id]/accept/+server';
import { POST as dismissSplit } from './splits/[id]/dismiss/+server';
import { POST as createTransaction } from './transactions/+server';
import {
	DELETE as deleteTransaction,
	GET as getTransaction,
	PATCH as updateTransaction
} from './transactions/[id]/+server';
import { POST as createWatch } from './watchlist/+server';
import { DELETE as deleteWatch, PATCH as updateWatch } from './watchlist/[id]/+server';

type Handler = (event: never) => Response | Promise<Response>;
type Answer = {
	data?: Record<string, unknown>;
	error?: { code: string; message: string; reason?: string };
};

async function send(handler: Handler, { id, body, search = '' }: Sent = {}) {
	const url = new URL(`https://invest.example.com/api/v1/x${search}`);
	const request = new Request(
		url,
		handler === searchSecurities ? {} : { method: 'POST', body: JSON.stringify(body) ?? null }
	);
	const response = await handler({ request, url, params: { id } } as never);
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the envelope under test
	const answer = (await response.json()) as Answer;
	return { status: response.status, ...answer };
}
type Sent = { id?: string; body?: unknown; search?: string };

const refusal = (status: number, reason?: string) => ({
	status,
	error: { code: status === 404 ? 'not_found' : 'conflict', ...(reason ? { reason } : {}) }
});
const INVALID = { status: 400, error: { code: 'validation_failed' } };

const db = () => state.db as ReturnType<typeof createTestDb>;
const OTHER = { id: 'user-b', name: 'Bea', email: 'bea@example.com' };

function seed() {
	state.db = createTestDb();
	db().insert(schema.user).values(OTHER).run();
	db()
		.insert(schema.investmentAccount)
		.values([
			{
				id: 'tfsa',
				userId: TEST_USER.id,
				name: 'TFSA',
				type: 'tfsa',
				baseCurrency: 'CAD',
				cashStartDate: '2026-11-01',
				cashStartAmount: '1000'
			},
			{ id: 'rrsp', userId: TEST_USER.id, name: 'RRSP', type: 'rrsp', baseCurrency: 'CAD' },
			{ id: 'bea', userId: OTHER.id, name: 'Bea', type: 'tfsa', baseCurrency: 'CAD' }
		])
		.run();
	db()
		.insert(schema.security)
		.values([
			{
				id: 'shop',
				ticker: 'SHOP',
				market: 'TSX',
				name: 'Shopify',
				type: 'stock',
				currency: 'CAD'
			},
			{ id: 'vti', ticker: 'VTI', market: 'US', name: 'Vanguard', type: 'etf', currency: 'USD' }
		])
		.run();
	db()
		.insert(schema.investmentTransaction)
		.values([
			{
				id: 'buy',
				userId: TEST_USER.id,
				accountId: 'tfsa',
				securityId: 'shop',
				type: 'buy',
				date: '2026-10-01',
				entryOrder: 1,
				quantity: '10',
				price: '100',
				commission: '5',
				fxRate: '1',
				note: 'First'
			},
			{
				id: 'bea-deposit',
				userId: OTHER.id,
				accountId: 'bea',
				type: 'deposit',
				date: '2026-11-20',
				entryOrder: 1,
				quantity: '0',
				price: '0',
				amount: '5',
				fxRate: '1'
			}
		])
		.run();
	db()
		.insert(schema.securityClose)
		.values({ securityId: 'shop', date: '2026-12-03', close: '150' })
		.run();
	db()
		.insert(schema.fxRate)
		.values([
			{ currency: 'USD', date: '2026-11-27', rate: '1.40' },
			{ currency: 'USD', date: '2026-12-03', rate: '1.41' }
		])
		.run();
	db()
		.insert(schema.securitySplit)
		.values([
			{
				id: 'provider',
				securityId: 'shop',
				exDate: '2026-11-05',
				numerator: '2',
				denominator: '1',
				source: 'provider',
				status: 'applied'
			},
			{
				id: 'pending',
				securityId: 'shop',
				exDate: '2026-12-01',
				numerator: '1.5',
				denominator: '1',
				source: 'provider',
				status: 'pending'
			}
		])
		.run();
	db()
		.insert(schema.watchlistEntry)
		.values({ id: 'bea-watch', userId: OTHER.id, securityId: 'shop', addedDate: '2026-12-03' })
		.run();
	db()
		.insert(schema.alert)
		.values({
			id: 'bea-alert',
			userId: OTHER.id,
			securityId: 'shop',
			direction: 'at_or_below',
			price: '60',
			priceDate: '2026-12-03',
			state: 'fired'
		})
		.run();
}

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-12-04T20:00:00Z'), toFake: ['Date'] });
	vi.clearAllMocks();
	requireApiKey.mockResolvedValue({ ok: true, apiKeyId: 'k1', userId: TEST_USER.id });
	state.maxTracked = 6;
	seed();
});

afterEach(() => vi.useRealTimers());

it.each<[string, Handler]>([
	['accounts:write', createAccount],
	['accounts:write', updateAccount],
	['accounts:write', deleteAccount],
	['accounts:write', setCashStart],
	['accounts:write', clearCashStart],
	['transactions:write', createTransaction],
	['transactions:write', updateTransaction],
	['transactions:write', deleteTransaction],
	['securities:write', createSecurity],
	['securities:search', searchSecurities],
	['securities:write', createSplit],
	['securities:write', updateSplit],
	['securities:write', deleteSplit],
	['securities:write', acceptSplit],
	['securities:write', dismissSplit],
	['watchlist:write', createWatch],
	['watchlist:write', updateWatch],
	['watchlist:write', deleteWatch],
	['alerts:write', createAlert],
	['alerts:write', rearmAlert],
	['alerts:write', deleteAlert]
])('asks for %s', async (scope, handler) => {
	requireApiKey.mockResolvedValue({
		ok: false,
		status: 401,
		code: 'invalid_api_key',
		message: 'No.'
	});

	expect(await send(handler, { id: 'x', body: {} })).toMatchObject({ status: 401 });
	expect(requireApiKey).toHaveBeenCalledExactlyOnceWith(expect.any(Request), scope);
});

it.each<[string, Handler, Sent]>([
	['an Account to edit', updateAccount, { id: 'bea', body: { name: 'Mine' } }],
	['an Account to delete', deleteAccount, { id: 'bea' }],
	['a cash start to set', setCashStart, { id: 'bea', body: { date: '2026-11-01', amount: 1 } }],
	['a cash start to clear', clearCashStart, { id: 'bea' }],
	['a Transaction to edit', updateTransaction, { id: 'bea-deposit', body: { amount: 1 } }],
	['a Transaction to delete', deleteTransaction, { id: 'bea-deposit' }],
	[
		'an Account to deposit into',
		createTransaction,
		{ body: { type: 'deposit', accountId: 'bea', date: '2026-12-01', amount: 1 } }
	],
	[
		'an Account to move a Transaction to',
		updateTransaction,
		{ id: 'buy', body: { accountId: 'bea' } }
	],
	['a Watchlist entry to edit', updateWatch, { id: 'bea-watch', body: { note: 'Mine' } }],
	['a Watchlist entry to delete', deleteWatch, { id: 'bea-watch' }],
	['an Alert to re-arm', rearmAlert, { id: 'bea-alert' }],
	['an Alert to delete', deleteAlert, { id: 'bea-alert' }]
])("answers 404 for another user's id: %s", async (_name, handler, sent) => {
	const answer = await send(handler, sent);

	expect(answer).toMatchObject(refusal(404));
	expect(answer.error?.message).not.toContain('Refresh');
});

it.each<[string, Handler, Sent]>([
	['no account type', createAccount, { body: { name: 'A', baseCurrency: 'CAD' } }],
	['an empty edit', updateAccount, { id: 'tfsa', body: {} }],
	['an unknown field', updateAccount, { id: 'tfsa', body: { nmae: 'A' } }],
	['an impossible date', setCashStart, { id: 'tfsa', body: { date: '2026-02-30', amount: 1 } }],
	['an unknown type', createTransaction, { body: { type: 'gift' } }],
	[
		'a field of another type',
		createTransaction,
		{ body: { type: 'deposit', accountId: 'tfsa', date: '2026-12-01', amount: 1, price: 1 } }
	],
	[
		'a zero deposit',
		createTransaction,
		{ body: { type: 'deposit', accountId: 'tfsa', date: '2026-12-01', amount: 0 } }
	],
	['a Dividend field on a buy', updateTransaction, { id: 'buy', body: { amount: 1 } }],
	['a negative quantity', updateTransaction, { id: 'buy', body: { quantity: -1 } }],
	['a market it does not know', createSecurity, { body: { ticker: 'A', market: 'LSE' } }],
	['an empty search', searchSecurities, { search: '?q=' }],
	['no search', searchSecurities, {}],
	[
		'a 1:1 split',
		createSplit,
		{ body: { securityId: 'shop', exDate: '2026-12-02', numerator: 1, denominator: 1 } }
	],
	['an edit to a 1:1 split', updateSplit, { id: 'provider', body: { numerator: 1 } }],
	[
		'an also-alert without a target price',
		createWatch,
		{ body: { securityId: 'shop', alsoAlert: true } }
	],
	[
		'an alert at zero',
		createAlert,
		{ body: { securityId: 'shop', direction: 'at_or_above', price: 0 } }
	]
])('answers 400 for %s', async (_name, handler, sent) => {
	expect(await send(handler, sent)).toMatchObject(INVALID);
});

describe('accounts', () => {
	it('creates, edits only what is sent, and deletes', async () => {
		const created = await send(createAccount, {
			body: { name: ' FHSA ', type: 'fhsa', baseCurrency: 'USD' }
		});
		expect(created).toMatchObject({
			status: 201,
			data: { name: 'FHSA', type: 'fhsa', baseCurrency: 'USD', cash: null }
		});
		const id = String(created.data?.id);

		expect(await send(updateAccount, { id, body: { name: 'House' } })).toMatchObject({
			status: 200,
			data: { id, name: 'House', type: 'fhsa', baseCurrency: 'USD' }
		});
		expect(await send(deleteAccount, { id })).toEqual({ status: 200, data: { id } });
		expect(await send(deleteAccount, { id })).toMatchObject(refusal(404));
	});

	it('sets and clears the cash start', async () => {
		expect(
			await send(setCashStart, { id: 'rrsp', body: { date: '2026-11-01', amount: 250.5 } })
		).toMatchObject({
			status: 200,
			data: { cashStart: { date: '2026-11-01', amount: '250.5' }, cash: '250.5' }
		});
		expect(await send(clearCashStart, { id: 'rrsp' })).toMatchObject({
			status: 200,
			data: { cashStart: null, cash: null }
		});
	});

	it('refuses a new currency or a delete while amounts depend on it', async () => {
		const toUsd = { body: { baseCurrency: 'USD' } };
		expect(await send(updateAccount, { id: 'tfsa', ...toUsd })).toMatchObject(
			refusal(409, 'cash_start_set')
		);
		expect(await send(deleteAccount, { id: 'tfsa' })).toMatchObject(
			refusal(409, 'has_transactions')
		);

		await send(createTransaction, {
			body: { type: 'deposit', accountId: 'rrsp', date: '2026-12-01', amount: 1 }
		});
		expect(await send(updateAccount, { id: 'rrsp', ...toUsd })).toMatchObject(
			refusal(409, 'has_cash_transactions')
		);
	});
});

const trade = {
	type: 'buy',
	accountId: 'tfsa',
	securityId: 'vti',
	date: '2026-11-29',
	quantity: 2,
	price: '250.10'
};
const record = (body: object) => send(createTransaction, { body });
const edit = (id: unknown, body: object) => send(updateTransaction, { id: String(id), body });

describe('POST /transactions', () => {
	it.each([
		[trade, { quantity: '2', price: '250.1', commission: '0', fxRate: '1.4', ticker: 'VTI' }],
		[
			{ ...trade, securityId: 'shop', type: 'sell', commission: 1, fxRate: 1.3, note: 'Trim' },
			{ type: 'sell', fxRate: '1', commission: '1', note: 'Trim' }
		],
		[
			{
				type: 'dividend',
				accountId: 'tfsa',
				securityId: 'shop',
				date: '2026-12-01',
				amount: 4.25,
				withholdingTax: '0.5'
			},
			{ type: 'dividend', amount: '4.25', withholdingTax: '0.5' }
		],
		[
			{ type: 'withdrawal', accountId: 'tfsa', date: '2026-12-01', amount: 100 },
			{ type: 'withdrawal', amount: '100', securityId: null }
		],
		[
			{ type: 'cash_correction', accountId: 'tfsa', date: '2026-12-01', amount: 900 },
			{ type: 'cash_correction', amount: '-100', cashTo: '900' }
		]
	])('records %o', async (body, saved) => {
		expect(await record(body)).toMatchObject({ status: 201, data: saved });
	});

	it('uses a sent FX rate instead of the stored one', async () => {
		expect(await record({ ...trade, fxRate: 1.45 })).toMatchObject({ data: { fxRate: '1.45' } });
	});

	it('refuses a USD one with no stored rate that old', async () => {
		expect(await record({ ...trade, date: '2026-01-05' })).toMatchObject(
			refusal(409, 'no_fx_rate')
		);
	});

	it('refuses an identical one unless it is allowed', async () => {
		await record(trade);
		const again = { ...trade, price: 250.1, commission: 9, fxRate: 1.5, note: 'Again' };

		expect(await record(again)).toMatchObject(refusal(409, 'duplicate'));
		expect(await record({ ...again, price: 251 })).toMatchObject({ status: 201 });
		expect(await record({ ...again, allowDuplicate: true })).toMatchObject({ status: 201 });
	});

	it('refuses an identical deposit, but not an identical Cash correction', async () => {
		const deposit = { type: 'deposit', accountId: 'tfsa', date: '2026-12-01', amount: 5 };
		await record(deposit);
		expect(await record(deposit)).toMatchObject(refusal(409, 'duplicate'));

		const correction = { ...deposit, type: 'cash_correction' };
		await record(correction);
		expect(await record(correction)).toMatchObject({ status: 201, data: { cashTo: '5' } });
	});

	it('records ones that differ from an earlier one only in quantity or amount', async () => {
		await record(trade);
		expect(await record({ ...trade, quantity: 3 })).toMatchObject({ status: 201 });

		const deposit = { type: 'deposit', accountId: 'tfsa', date: '2026-12-01', amount: 5 };
		await record(deposit);
		expect(await record({ ...deposit, amount: 6 })).toMatchObject({ status: 201 });
	});

	it('records Cash corrections that change nothing, as often as they are sent', async () => {
		const correction = {
			type: 'cash_correction',
			accountId: 'tfsa',
			date: '2026-12-01',
			amount: 5
		};
		await record(correction);
		await record(correction);
		expect(await record(correction)).toMatchObject({
			status: 201,
			data: { amount: '0', cashTo: '5' }
		});
	});

	it('sets Cash on the cash start date itself', async () => {
		expect(
			await record({ type: 'cash_correction', accountId: 'tfsa', date: '2026-11-01', amount: 900 })
		).toMatchObject({ status: 201, data: { cashTo: '900' } });
	});

	it('gives each broken rule its reason', async () => {
		const correction = { type: 'cash_correction', accountId: 'tfsa', amount: 1 };
		const shop = { ...trade, securityId: 'shop' };

		expect(await record({ ...shop, type: 'sell', quantity: 99 })).toMatchObject(
			refusal(409, 'below_zero')
		);
		expect(
			await record({
				type: 'dividend',
				accountId: 'rrsp',
				securityId: 'shop',
				date: '2026-12-01',
				amount: 1
			})
		).toMatchObject(refusal(409, 'no_prior_buy'));
		expect(await record({ ...correction, accountId: 'rrsp', date: '2026-12-01' })).toMatchObject(
			refusal(409, 'no_cash_start')
		);
		expect(await record({ ...correction, date: '2026-10-01' })).toMatchObject(
			refusal(409, 'before_cash_start')
		);

		state.maxTracked = 1;
		expect(await record(trade)).toMatchObject(refusal(409, 'tracked_cap'));
	});

	it("refuses setting Cash in a USD Account it can't be counted in", async () => {
		db()
			.insert(schema.investmentAccount)
			.values({
				id: 'usd',
				userId: TEST_USER.id,
				name: 'USD',
				type: 'other',
				baseCurrency: 'USD',
				cashStartDate: '2026-11-01',
				cashStartAmount: '0'
			})
			.run();
		await record({ ...trade, accountId: 'usd', securityId: 'shop' });

		expect(
			await record({ type: 'cash_correction', accountId: 'usd', date: '2026-12-01', amount: 1 })
		).toMatchObject(refusal(409, 'cash_not_countable'));
	});
});

describe('PATCH and DELETE /transactions/{id}', () => {
	it('changes only the fields sent', async () => {
		expect(await edit('buy', { price: 101 })).toMatchObject({
			status: 200,
			data: {
				id: 'buy',
				type: 'buy',
				date: '2026-10-01',
				quantity: '10',
				price: '101',
				commission: '5',
				note: 'First'
			}
		});
		expect(await edit('buy', { note: null })).toMatchObject({ data: { price: '101', note: null } });
	});

	it('changes only the fields sent on a Dividend', async () => {
		const { data } = await record({
			type: 'dividend',
			accountId: 'tfsa',
			securityId: 'shop',
			date: '2026-12-01',
			amount: 4,
			withholdingTax: 1
		});

		expect(await edit(data?.id, { amount: 5 })).toMatchObject({
			data: { type: 'dividend', amount: '5', withholdingTax: '1', date: '2026-12-01' }
		});
	});

	it('keeps the stored FX rate when the date changes', async () => {
		const { data } = await record(trade);

		expect(await edit(data?.id, { date: '2026-12-03' })).toMatchObject({
			data: { date: '2026-12-03', fxRate: '1.4' }
		});
	});

	it('needs a new FX rate to move to a USD Security, and none to move to a CAD one', async () => {
		expect(await edit('buy', { securityId: 'vti' })).toMatchObject(INVALID);
		expect(await edit('buy', { securityId: 'vti', fxRate: 1.39 })).toMatchObject({
			data: { ticker: 'VTI', fxRate: '1.39' }
		});
		expect(await edit('buy', { securityId: 'shop' })).toMatchObject({ data: { fxRate: '1' } });
	});

	it('keeps the difference a Cash correction recorded, until an amount is sent', async () => {
		const { data } = await record({
			type: 'cash_correction',
			accountId: 'tfsa',
			date: '2026-12-01',
			amount: 900
		});

		expect(await edit(data?.id, { note: 'Fees' })).toMatchObject({
			data: { amount: '-100', cashTo: '900', note: 'Fees' }
		});
		expect(await edit(data?.id, { date: '2026-12-02' })).toMatchObject(INVALID);
		expect(await edit(data?.id, { date: '2026-12-02', amount: 950 })).toMatchObject({
			data: { date: '2026-12-02', amount: '-50', cashTo: '950' }
		});
	});

	it('lets a buy become a sell only within its form', async () => {
		expect(await edit('buy', { type: 'dividend' })).toMatchObject(refusal(409, 'type_change'));
		expect(await edit('buy', { type: 'sell' })).toMatchObject(refusal(409, 'below_zero'));
	});

	it('deletes, unless a later sell needs it', async () => {
		const sell = await record({ ...trade, securityId: 'shop', type: 'sell' });
		expect(await send(deleteTransaction, { id: 'buy' })).toMatchObject(refusal(409, 'below_zero'));

		await send(deleteTransaction, { id: String(sell.data?.id) });
		expect(await send(deleteTransaction, { id: 'buy' })).toEqual({
			status: 200,
			data: { id: 'buy' }
		});
		const url = new URL('https://invest.example.com/api/v1/x');
		const gone = await getTransaction({
			request: new Request(url),
			url,
			params: { id: 'buy' }
		} as never);
		expect(gone.status).toBe(404);
	});
});

describe('securities', () => {
	const ry = {
		ticker: 'RY',
		market: 'TSX',
		name: 'Royal Bank',
		type: 'stock',
		currency: 'CAD',
		isin: null
	};

	it('answers search results and the calls left', async () => {
		state.search = { kind: 'ok', value: [ry] };

		expect(await send(searchSecurities, { search: '?q=royal' })).toEqual({
			status: 200,
			data: { results: [ry], callsLeft: 17 }
		});
	});

	it.each([
		['rateLimited', 429, 'rate_limited', 'provider_limit'],
		['authFailed', 502, 'internal_error', 'provider_refused'],
		['notSupported', 502, 'internal_error', 'provider_not_supported'],
		['unavailable', 503, 'internal_error', 'provider_unavailable']
	])('answers a search that is %s with %i %s', async (kind, status, code, reason) => {
		state.search = { kind, detail: 'secret detail' };

		const answer = await send(searchSecurities, { search: '?q=royal' });

		expect(answer).toMatchObject({ status, error: { code, reason } });
		expect(answer.error?.message).not.toContain('secret');
	});

	it('adds a search result once, and Backfills it only then', async () => {
		const added = await send(createSecurity, { body: ry });
		expect(added).toMatchObject({ status: 200, data: { ...ry, created: true } });

		expect(await send(createSecurity, { body: { ...ry, ticker: 'ry' } })).toMatchObject({
			data: { id: added.data?.id, created: false }
		});
		expect(backfillNewSecurity).toHaveBeenCalledOnce();
	});
});

describe('splits', () => {
	const split = { securityId: 'shop', exDate: '2026-12-02', numerator: 3, denominator: '1' };

	it('adds, edits only what is sent, and deletes', async () => {
		const added = await send(createSplit, { body: split });
		expect(added).toMatchObject({
			status: 201,
			data: { numerator: '3', denominator: '1', source: 'user', status: 'applied' }
		});
		const id = String(added.data?.id);

		expect(await send(updateSplit, { id, body: { numerator: 4 } })).toMatchObject({
			status: 200,
			data: { id, exDate: '2026-12-02', numerator: '4', denominator: '1' }
		});
		expect(await send(deleteSplit, { id })).toEqual({ status: 200, data: { id } });
		expect(await send(deleteSplit, { id })).toMatchObject(refusal(404));
	});

	it("answers the user's own split when a provider one is edited, and the old id is gone", async () => {
		const edited = await send(updateSplit, { id: 'provider', body: { numerator: 4 } });

		expect(edited).toMatchObject({ data: { numerator: '4', source: 'user', status: 'applied' } });
		expect(edited.data?.id).not.toBe('provider');
		expect(
			await send(updateSplit, { id: 'provider', body: { exDate: '2026-11-20' } })
		).toMatchObject(refusal(404));
	});

	it.each([
		[acceptSplit, 'applied'],
		[dismissSplit, 'dismissed']
	])('reviews a Pending split once', async (review, status) => {
		expect(await send(review, { id: 'pending' })).toMatchObject({
			status: 200,
			data: { id: 'pending', status }
		});
		expect(await send(review, { id: 'pending' })).toMatchObject(refusal(409, 'not_pending'));
		expect(await send(review, { id: 'nope' })).toMatchObject(refusal(404));
	});

	it('still counts the other splits when one is deleted', async () => {
		const second = await send(createSplit, { body: { ...split, numerator: 2 } });
		await send(createSplit, { body: { ...split, securityId: 'vti', numerator: 2 } });
		await record({ ...trade, securityId: 'shop', type: 'sell', quantity: 15 });
		await record(trade);
		await record({ ...trade, type: 'sell', date: '2026-12-03', quantity: 3 });

		// 20 SHOP after the first split and 4 VTI after its own: both sells still fit.
		expect(await send(deleteSplit, { id: String(second.data?.id) })).toMatchObject({ status: 200 });
	});

	it('refuses a second split on a date, and one a later sell rules out', async () => {
		expect(await send(createSplit, { body: { ...split, exDate: '2026-11-05' } })).toMatchObject(
			refusal(409, 'split_exists')
		);

		await record({ ...trade, securityId: 'shop', type: 'sell', quantity: 15 });
		expect(await send(deleteSplit, { id: 'provider' })).toMatchObject(refusal(409, 'below_zero'));
	});
});

describe('watchlist', () => {
	it('adds with an alert already met, edits only what is sent, and removes', async () => {
		const met = { date: '2026-12-03', close: '150' };
		const added = await send(createWatch, {
			body: { securityId: 'shop', targetPrice: 160, note: 'Dip', alsoAlert: true }
		});
		expect(added).toMatchObject({
			status: 201,
			data: { ticker: 'SHOP', targetPrice: '160', note: 'Dip', alreadyMet: met }
		});
		const id = String(added.data?.id);

		expect(await send(updateWatch, { id, body: { note: 'Wait' } })).toMatchObject({
			status: 200,
			data: { id, targetPrice: '160', note: 'Wait', alreadyMet: null }
		});
		expect(await send(updateWatch, { id, body: { targetPrice: 155 } })).toMatchObject({
			data: { targetPrice: '155', note: 'Wait', alreadyMet: met }
		});
		expect(await send(updateWatch, { id, body: { targetPrice: null } })).toMatchObject({
			data: { targetPrice: null, note: 'Wait' }
		});
		expect(await send(deleteWatch, { id })).toEqual({ status: 200, data: { id } });
	});

	it('refuses a Security already watched, or one too many', async () => {
		await send(createWatch, { body: { securityId: 'shop' } });
		expect(await send(createWatch, { body: { securityId: 'shop' } })).toMatchObject(
			refusal(409, 'already_watched')
		);

		state.maxTracked = 1;
		expect(await send(createWatch, { body: { securityId: 'vti' } })).toMatchObject(
			refusal(409, 'tracked_cap')
		);
		expect(await send(createWatch, { body: { securityId: 'nope' } })).toMatchObject(refusal(404));
	});
});

describe('alerts', () => {
	const alert = { securityId: 'shop', direction: 'at_or_above', price: '200' };

	it('arms one, says when a close already meets it, and deletes it', async () => {
		const armed = await send(createAlert, { body: alert });
		expect(armed).toMatchObject({
			status: 201,
			data: { ticker: 'SHOP', state: 'armed', price: '200', alreadyMet: null }
		});
		expect(await send(createAlert, { body: { ...alert, price: 140 } })).toMatchObject({
			data: { alreadyMet: { date: '2026-12-03', close: '150' } }
		});

		const id = String(armed.data?.id);
		expect(await send(rearmAlert, { id })).toMatchObject(refusal(409, 'already_armed'));
		expect(await send(deleteAlert, { id })).toEqual({ status: 200, data: { id } });
	});

	it('re-arms a fired one', async () => {
		db()
			.insert(schema.alert)
			.values({
				id: 'fired',
				userId: TEST_USER.id,
				securityId: 'shop',
				direction: 'at_or_above',
				price: '140',
				priceDate: '2026-12-01',
				state: 'fired',
				firedDate: '2026-12-02',
				firedClose: '141'
			})
			.run();

		expect(await send(rearmAlert, { id: 'fired' })).toMatchObject({
			status: 200,
			data: {
				id: 'fired',
				state: 'armed',
				firedDate: null,
				alreadyMet: { date: '2026-12-03', close: '150' }
			}
		});
	});

	it('refuses one too many tracked Securities', async () => {
		state.maxTracked = 1;

		expect(await send(createAlert, { body: { ...alert, securityId: 'vti' } })).toMatchObject(
			refusal(409, 'tracked_cap')
		);
	});
});
