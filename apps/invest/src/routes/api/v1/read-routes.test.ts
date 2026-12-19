// Every read route against a migrated database: the scope it asks for, what it answers, and that
// a key never reaches another user's records. The key check, query errors and 500s are covered
// once in `#lib/server/api/read-route.test.ts`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown, userId: 'user-a' }));
const requireApiKey = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/api/require-api-key.js', () => ({ requireApiKey }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { GET as accounts } from './accounts/+server';
import { GET as account } from './accounts/[id]/+server';
import { GET as alerts } from './alerts/+server';
import { GET as couldBuy } from './could-buy/+server';
import { GET as dividends } from './dividends/+server';
import { GET as fxRates } from './fx-rates/+server';
import { GET as holdings } from './holdings/+server';
import { GET as portfolio } from './portfolio/+server';
import { GET as valueHistory } from './portfolio/value-history/+server';
import { GET as securities } from './securities/+server';
import { GET as security } from './securities/[id]/+server';
import { GET as closes } from './securities/[id]/closes/+server';
import { GET as splits } from './securities/[id]/splits/+server';
import { GET as pendingSplits } from './splits/pending/+server';
import { GET as transactions } from './transactions/+server';
import { GET as transaction } from './transactions/[id]/+server';
import { GET as watchlist } from './watchlist/+server';

type Handler = (event: never) => Response | Promise<Response>;
type Body = { data?: unknown; error?: { code: string; message: string } };

async function get(handler: Handler, search = '', id?: string) {
	const url = new URL(`https://invest.example.com/api/v1/x${search}`);
	const response = await handler({ request: new Request(url), url, params: { id } } as never);
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the envelope under test
	const body = (await response.json()) as Body;
	return { status: response.status, data: body.data, error: body.error };
}

const OTHER = { id: 'user-b', name: 'Bea', email: 'bea@example.com' };
const scopeAsked = () => requireApiKey.mock.lastCall?.[1];

/**
 * Ada: 10 SHOP bought at 100 CAD, 4 sold at 120, a 2:1 split on Dec 3, a dividend, and Cash from
 * Nov 1. Bea: one Account and one deposit.
 */
function seed() {
	const db = createTestDb();
	state.db = db;
	db.insert(schema.user).values(OTHER).run();
	db.insert(schema.investmentAccount)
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
	db.insert(schema.security)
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
	const base = { userId: TEST_USER.id, accountId: 'tfsa', securityId: 'shop', fxRate: '1' };
	const none = { quantity: '0', price: '0' };
	db.insert(schema.investmentTransaction)
		.values([
			{
				...base,
				id: 'buy',
				type: 'buy',
				date: '2026-10-01',
				entryOrder: 1,
				quantity: '10',
				price: '100'
			},
			{
				...base,
				id: 'sell',
				type: 'sell',
				date: '2026-11-10',
				entryOrder: 2,
				quantity: '4',
				price: '120'
			},
			{
				...base,
				...none,
				id: 'div',
				type: 'dividend',
				date: '2026-11-20',
				entryOrder: 3,
				amount: '12.5'
			},
			{
				...base,
				...none,
				id: 'bea-deposit',
				userId: OTHER.id,
				accountId: 'bea',
				securityId: null,
				type: 'deposit',
				date: '2026-11-20',
				entryOrder: 1,
				amount: '5'
			}
		])
		.run();
	db.insert(schema.securityClose)
		.values([
			{ securityId: 'shop', date: '2025-06-02', close: '80' },
			{ securityId: 'shop', date: '2026-12-02', close: '130' },
			{ securityId: 'shop', date: '2026-12-03', close: '66.25' }
		])
		.run();
	db.insert(schema.fxRate)
		.values([
			{ currency: 'USD', date: '2025-06-02', rate: '1.30' },
			{ currency: 'USD', date: '2026-12-03', rate: '1.40' }
		])
		.run();
	const split = { numerator: '2', denominator: '1', source: 'user' as const };
	db.insert(schema.securitySplit)
		.values([
			{ ...split, id: 'applied', securityId: 'shop', exDate: '2026-12-03', status: 'applied' },
			{ ...split, id: 'pending', securityId: 'vti', exDate: '2026-12-10', status: 'pending' },
			{ ...split, id: 'dismissed', securityId: 'shop', exDate: '2026-01-05', status: 'dismissed' }
		])
		.run();
	for (const userId of [TEST_USER.id, OTHER.id]) {
		db.insert(schema.watchlistEntry)
			.values({
				userId,
				securityId: 'shop',
				targetPrice: '60',
				targetPriceDate: '2026-12-03',
				addedDate: '2026-12-03'
			})
			.run();
		db.insert(schema.alert)
			.values({
				userId,
				securityId: 'shop',
				direction: 'at_or_below',
				price: '60',
				priceDate: '2026-12-03',
				state: 'armed'
			})
			.run();
	}
}

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-12-04T20:00:00Z'), toFake: ['Date'] });
	state.userId = TEST_USER.id;
	requireApiKey.mockImplementation(async () => ({
		ok: true,
		apiKeyId: 'k1',
		userId: state.userId
	}));
	seed();
});

afterEach(() => vi.useRealTimers());

describe('accounts', () => {
	it("lists the owner's Accounts with their Cash", async () => {
		const { data } = await get(accounts);

		expect(scopeAsked()).toBe('accounts:read');
		// 1000 + 4 × 120 + 12.5; the buy predates the cash start.
		expect(data).toMatchObject([
			{ id: 'rrsp', cash: null },
			{ id: 'tfsa', cash: '1492.5' }
		]);
	});

	it("answers one, and 404 for another user's", async () => {
		expect((await get(account, '', 'tfsa')).data).toMatchObject({ id: 'tfsa', cash: '1492.5' });
		expect(scopeAsked()).toBe('accounts:read');
		expect(await get(account, '', 'bea')).toMatchObject({
			status: 404,
			error: { code: 'not_found', message: 'Account not found.' }
		});
	});
});

describe('transactions', () => {
	const listed = async (search: string) =>
		((await get(transactions, search)).data as { id: string }[]).map((t) => t.id);

	it("lists the owner's, newest first, with realized gains", async () => {
		const { data } = await get(transactions);

		expect(scopeAsked()).toBe('transactions:read');
		expect(data).toMatchObject([
			{ id: 'div', amount: '12.5', realizedCad: null },
			{ id: 'sell', realizedNative: '80', realizedCad: '80' },
			{ id: 'buy', price: '100' }
		]);
	});

	it.each([
		['?type=buy', ['buy']],
		['?limit=1', ['div']],
		['?startDate=2026-11-10&endDate=2026-11-20', ['div', 'sell']],
		['?securityId=vti', []],
		['?accountId=tfsa&type=sell', ['sell']],
		['?accountId=bea', []]
	])('filters by %s', async (search, expected) => {
		expect(await listed(search)).toEqual(expected);
	});

	it.each(['?type=transfer', '?startDate=2026-11-10', '?limit=201'])(
		'answers 400 for %s',
		async (search) => {
			expect(await get(transactions, search)).toMatchObject({
				status: 400,
				error: { code: 'validation_failed' }
			});
		}
	);

	it("answers one, and 404 for another user's", async () => {
		expect((await get(transaction, '', 'sell')).data).toMatchObject({
			id: 'sell',
			realizedCad: '80'
		});
		expect(scopeAsked()).toBe('transactions:read');
		expect((await get(transaction, '', 'bea-deposit')).status).toBe(404);
	});
});

describe('securities and market data', () => {
	it('lists every Security', async () => {
		expect((await get(securities)).data).toMatchObject([{ id: 'shop' }, { id: 'vti' }]);
		expect(scopeAsked()).toBe('securities:read');
	});

	it("answers one with its latest close and daily change in today's share terms", async () => {
		expect((await get(security, '', 'shop')).data).toMatchObject({
			ticker: 'SHOP',
			latestClose: { date: '2026-12-03', close: '66.25', change: '1.25' }
		});
		expect((await get(security, '', 'vti')).data).toMatchObject({ latestClose: null });
	});

	it('answers closes as traded and adjusted, for the last year unless asked for more', async () => {
		expect((await get(closes, '', 'shop')).data).toEqual([
			{ date: '2026-12-02', close: '130', adjustedClose: '65' },
			{ date: '2026-12-03', close: '66.25', adjustedClose: '66.25' }
		]);
		expect((await get(closes, '?startDate=2025-01-01&endDate=2025-12-31', 'shop')).data).toEqual([
			{ date: '2025-06-02', close: '80', adjustedClose: '40' }
		]);
	});

	it('answers its Splits without dismissed ones, and every Pending split', async () => {
		expect((await get(splits, '', 'shop')).data).toMatchObject([{ id: 'applied' }]);
		expect((await get(pendingSplits)).data).toMatchObject([{ id: 'pending', ticker: 'VTI' }]);
		expect(scopeAsked()).toBe('securities:read');
	});

	it.each([
		['security', security],
		['closes', closes],
		['splits', splits]
	] as [string, Handler][])('%s answers 404 for an unknown Security', async (_name, handler) => {
		expect((await get(handler, '', 'nope')).status).toBe(404);
		expect(scopeAsked()).toBe('securities:read');
	});

	it('answers USD/CAD for the last year unless asked for more', async () => {
		expect((await get(fxRates)).data).toEqual([{ date: '2026-12-03', rate: '1.40' }]);
		expect(scopeAsked()).toBe('securities:read');
		expect((await get(fxRates, '?startDate=2025-01-01&endDate=2026-12-31')).data).toHaveLength(2);
	});
});

describe('portfolio', () => {
	it('answers Holdings with average cost, realized gain and daily change', async () => {
		const { data } = await get(holdings);

		expect(scopeAsked()).toBe('portfolio:read');
		// 6 left, split 2:1 into 12 at an average cost of 50.
		expect(data).toMatchObject([
			{
				accountId: 'tfsa',
				securityId: 'shop',
				quantity: '12',
				averageCostNative: '50',
				realizedCad: '80',
				valueCad: '795',
				dailyChangeCad: '15'
			}
		]);
		expect(data).not.toHaveProperty('0.todayCad');
	});

	it('rolls the Portfolio up in CAD', async () => {
		expect((await get(portfolio)).data).toMatchObject({
			valueCad: '795',
			dailyChangeCad: '15',
			investedCad: '1000',
			realizedCadThisYear: '80',
			cash: { totalCad: '1492.5' },
			accounts: [{ id: 'tfsa', valueCad: '795' }]
		});
		expect(scopeAsked()).toBe('portfolio:read');
	});

	it('answers value history as decimal strings', async () => {
		expect((await get(valueHistory)).data).toEqual({
			points: [
				{ date: '2026-12-02', valueCad: '780.00', costCad: '600.00', partial: false },
				{ date: '2026-12-03', valueCad: '795.00', costCad: '600.00', partial: false }
			],
			earlierHistoryNotCharted: false
		});
		expect(scopeAsked()).toBe('portfolio:read');
	});

	it('reaches further back with weekly value history points, never repeating a day', async () => {
		const buy = { accountId: 'tfsa', securityId: 'shop', type: 'buy' as const, fxRate: '1' };
		(state.db as ReturnType<typeof createTestDb>)
			.insert(schema.investmentTransaction)
			.values({
				...buy,
				userId: TEST_USER.id,
				date: '2025-06-01',
				entryOrder: 9,
				quantity: '1',
				price: '80'
			})
			.run();

		const { data } = await get(valueHistory, '?startDate=2025-01-01&endDate=2026-12-31');

		expect((data as { points: { date: string }[] }).points.map((p) => p.date)).toEqual([
			'2025-06-02',
			'2026-12-02',
			'2026-12-03'
		]);
	});

	it('answers Dividends, with totals that ignore the filters', async () => {
		expect((await get(dividends)).data).toMatchObject({
			dividends: [{ id: 'div', accountId: 'tfsa', securityId: 'shop', cad: '12.5' }],
			thisYear: '12.5',
			last12Months: '12.5'
		});
		expect(scopeAsked()).toBe('portfolio:read');
		expect((await get(dividends, '?startDate=2026-01-01&endDate=2026-01-31')).data).toMatchObject({
			dividends: [],
			thisYear: '12.5'
		});
	});
});

describe('could-buy', () => {
	it("answers the shares an Account's Cash buys", async () => {
		expect((await get(couldBuy, '?accountId=tfsa&securityId=shop')).data).toEqual({
			accountId: 'tfsa',
			securityId: 'shop',
			baseCurrency: 'CAD',
			cash: '1492.5',
			currency: 'CAD',
			latestClose: { date: '2026-12-03', close: '66.25' },
			shares: '22.528301'
		});
		expect(scopeAsked()).toBe('portfolio:read');
	});

	it("answers null for an Account with no cash start, never another Account's Cash", async () => {
		expect((await get(couldBuy, '?accountId=rrsp&securityId=shop')).data).toMatchObject({
			accountId: 'rrsp',
			cash: null,
			shares: null
		});
	});

	it("answers 404 for another user's Account or an unknown Security, 400 with one missing", async () => {
		expect((await get(couldBuy, '?accountId=bea&securityId=shop')).status).toBe(404);
		expect((await get(couldBuy, '?accountId=tfsa&securityId=nope')).status).toBe(404);
		expect(await get(couldBuy, '?accountId=tfsa')).toMatchObject({
			status: 400,
			error: { message: 'securityId is required' }
		});
	});
});

describe('watchlist and alerts', () => {
	it("answers only the owner's Watchlist", async () => {
		expect((await get(watchlist)).data).toMatchObject([{ ticker: 'SHOP', shownTarget: '60' }]);
		expect(scopeAsked()).toBe('watchlist:read');
	});

	it("answers only the owner's Alerts", async () => {
		expect((await get(alerts)).data).toMatchObject([{ ticker: 'SHOP', state: 'armed' }]);
		expect(scopeAsked()).toBe('alerts:read');
	});
});

describe('a user with nothing recorded', () => {
	it('gets empty answers, not errors', async () => {
		state.userId = 'nobody';

		for (const handler of [accounts, transactions, holdings, watchlist, alerts] as Handler[]) {
			expect(await get(handler)).toMatchObject({ status: 200, data: [] });
		}
		expect((await get(portfolio)).data).toMatchObject({ valueCad: null, cash: null });
		expect((await get(valueHistory)).data).toMatchObject({ points: [] });
	});
});
