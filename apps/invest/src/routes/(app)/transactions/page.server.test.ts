import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MarketData } from '#lib/server/market-data/types.js';

const state = vi.hoisted(() => ({
	db: undefined as unknown,
	marketData: undefined as unknown as MarketData
}));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/market-data/index.js', () => ({ getMarketData: () => state.marketData }));
vi.mock('#lib/server/market-data/backfill.js', () => ({
	backfillNewSecurity: vi.fn<() => void>()
}));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

import { providerCallCountQueries } from '#lib/server/db/queries/index.js';
import {
	investmentAccount,
	investmentTransaction,
	security,
	user as userTable
} from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { createFakeAdapter } from '#lib/server/market-data/fake.js';
import { createMarketData } from '#lib/server/market-data/seam.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { load as loadDashboard } from '../dashboard/+page.server';
import { actions, load } from './+page.server';

type Row = {
	id: string;
	note: string | null;
	type: string;
	date: string;
	accountName: string;
	ticker: string;
	quantity: string;
	price: string;
	realizedNative: string | null;
	realizedCad: string | null;
};
type HoldingRow = {
	accountName: string;
	ticker: string;
	market: string;
	currency: string;
	quantity: string;
	averageCostNative: string;
	averageCostCad: string;
	costNative: string;
	costCad: string;
};

const OTHER_USER = { id: 'user-b', name: 'Bea', email: 'bea@example.com' };

// `load` is auto-wrapped by @sentry/sveltekit, which reads `event.request` / `event.route`.
function loadEvent(path: string, user = TEST_USER) {
	return {
		locals: { user },
		request: new Request(`https://invest.example.com${path}`),
		url: new URL(`https://invest.example.com${path}`),
		route: { id: `/(app)${path}` }
	};
}

async function listTransactions(user = TEST_USER) {
	const run = load as unknown as (
		e: unknown
	) => Promise<{ transactions: Row[]; loadError?: string }>;
	return (await run(loadEvent('/transactions', user))).transactions;
}

async function listHoldings(user = TEST_USER) {
	const run = loadDashboard as unknown as (
		e: unknown
	) => Promise<{ holdings: HoldingRow[]; loadError?: string }>;
	return (await run(loadEvent('/dashboard', user))).holdings;
}

function post(action: keyof typeof actions, fields: Record<string, string>, user = TEST_USER) {
	return runAction(actions[action], actionEvent('/transactions', action, fields, { user }));
}

/** A Buy of 10 VTI in the TFSA at 100 USD on 2024-01-10 at 1.35; override any field. */
function buy(fields: Record<string, string> = {}) {
	return post('createTransaction', {
		type: 'buy',
		date: '2024-01-10',
		accountId: 'tfsa',
		securityId: 'vti',
		quantity: '10',
		price: '100',
		commission: '',
		fxRate: '1.35',
		note: '',
		...fields
	});
}

function sell(fields: Record<string, string> = {}) {
	return buy({ type: 'sell', ...fields });
}

/** The id of the user's only Transaction matching `match`. */
async function idOf(match: Partial<Row>) {
	const found = (await listTransactions()).filter((row) =>
		Object.entries(match).every(([k, v]) => row[k as keyof Row] === v)
	);
	if (found.length !== 1) throw new Error(`expected one transaction, found ${found.length}`);
	return found[0].id;
}

function addSecurity(id: string, ticker: string, market: 'TSX' | 'US' = 'US') {
	const db = state.db as ReturnType<typeof createTestDb>;
	db.insert(security)
		.values({
			id,
			ticker,
			market,
			name: `${ticker} Inc`,
			type: 'stock',
			currency: market === 'US' ? 'USD' : 'CAD',
			isin: null
		})
		.run();
}

beforeEach(() => {
	const db = createTestDb();
	db.insert(userTable).values(OTHER_USER).run();
	db.insert(investmentAccount)
		.values([
			{ id: 'tfsa', userId: TEST_USER.id, name: 'TFSA', type: 'tfsa', baseCurrency: 'CAD' },
			{ id: 'rrsp', userId: TEST_USER.id, name: 'RRSP', type: 'rrsp', baseCurrency: 'USD' },
			{ id: 'theirs', userId: OTHER_USER.id, name: 'Theirs', type: 'tfsa', baseCurrency: 'CAD' }
		])
		.run();
	state.db = db;
	addSecurity('vti', 'VTI');
	addSecurity('xeqt', 'XEQT', 'TSX');
	state.marketData = createMarketData({
		adapter: createFakeAdapter(),
		dailyLimit: 5,
		counter: providerCallCountQueries
	});
});

describe('createTransaction', () => {
	it('records a Buy that the list shows and the Holdings derive from', async () => {
		const result = await buy({ commission: '5' });

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await listTransactions()).toMatchObject([
			{ type: 'buy', date: '2024-01-10', accountName: 'TFSA', ticker: 'VTI', quantity: '10' }
		]);
		expect(await listHoldings()).toEqual([
			{
				accountName: 'TFSA',
				ticker: 'VTI',
				market: 'US',
				currency: 'USD',
				quantity: '10',
				averageCostNative: '100.5',
				averageCostCad: '135.675',
				costNative: '1005',
				costCad: '1356.75'
			}
		]);
	});

	it('stores the FX rate of a CAD security as 1, whatever was posted', async () => {
		await buy({ securityId: 'xeqt', price: '30', fxRate: '1.4' });

		expect(await listHoldings()).toMatchObject([
			{ ticker: 'XEQT', costNative: '300', costCad: '300' }
		]);
	});

	it.each([
		['quantity', { quantity: '1.1234567' }],
		['quantity', { quantity: '0' }],
		['quantity', { quantity: '-5' }],
		['quantity', { quantity: '1e3' }],
		['price', { price: '10.12345' }],
		['commission', { commission: '-1' }],
		['fxRate', { fxRate: '' }],
		['date', { date: '2024-02-30' }],
		['securityId', { securityId: '' }],
		['type', { type: 'dividend' }]
	])('refuses a bad %s with a 400 and records nothing', async (field, fields) => {
		const result = await buy(fields);

		expect(result.status).toBe(400);
		expect(result.data?.form.errors[field]).toBeDefined();
		expect(await listTransactions()).toEqual([]);
	});

	it("refuses another user's Account with a 404", async () => {
		const result = await buy({ accountId: 'theirs' });

		expect(result).toMatchObject({ status: 404, data: { form: { message: { type: 'error' } } } });
		expect(await listTransactions()).toEqual([]);
	});

	it('refuses a Security that does not exist with a 404', async () => {
		expect((await buy({ securityId: 'gone' })).status).toBe(404);
	});
});

describe('the below-zero guard', () => {
	/** The error text of a 409 refusal, or `null` for any other outcome. */
	function refusalText(result: Awaited<ReturnType<typeof buy>>) {
		const message = result.data?.form.message;
		return result.status === 409 && message?.type === 'error' ? message.text : null;
	}

	it('refuses a sell of more than is held, naming the holding', async () => {
		await buy();

		expect(refusalText(await sell({ date: '2024-02-01', quantity: '10.5' }))).toMatch(
			/VTI holding in TFSA below zero.*10\.5.*Feb 01, 2024.*10 held/
		);
		expect(await listTransactions()).toHaveLength(1);
	});

	it('refuses a back-dated sell from before the buy that covers it', async () => {
		await buy({ date: '2024-03-01' });

		expect(refusalText(await sell({ date: '2024-02-01', quantity: '1' }))).toMatch(/below zero/);
	});

	it('refuses a back-dated sell that leaves a later sell short', async () => {
		await buy({ date: '2024-01-01' });
		await sell({ date: '2024-03-01', quantity: '8' });

		expect(refusalText(await sell({ date: '2024-02-01', quantity: '5' }))).toMatch(
			/sell of 8 on Mar 01, 2024/
		);
	});

	it('orders same-date Transactions by entry: a sell entered before its buy is short', async () => {
		await buy({ date: '2024-01-01', quantity: '5' });
		await sell({ date: '2024-02-01', quantity: '5' });

		// Entered after the sell, so applied after it on the same date.
		await buy({ date: '2024-02-01', quantity: '5' });
		expect(refusalText(await sell({ date: '2024-01-15', quantity: '1' }))).toMatch(
			/sell of 5 on Feb 01, 2024/
		);
	});

	it('refuses an edit that moves a buy after the sell it covers', async () => {
		await buy({ date: '2024-01-01' });
		await sell({ date: '2024-02-01', quantity: '4' });
		const id = await idOf({ type: 'buy' });

		const result = await post('updateTransaction', {
			id,
			type: 'buy',
			date: '2024-03-01',
			accountId: 'tfsa',
			securityId: 'vti',
			quantity: '10',
			price: '100',
			commission: '',
			fxRate: '1.35',
			note: ''
		});

		expect(refusalText(result)).toMatch(/sell of 4/);
		expect(await listTransactions()).toMatchObject([
			{ date: '2024-02-01' },
			{ date: '2024-01-01' }
		]);
	});

	it('refuses an edit that moves a buy to another account, leaving the sell short', async () => {
		await buy();
		await sell({ date: '2024-02-01', quantity: '4' });
		const id = await idOf({ type: 'buy' });

		const result = await post('updateTransaction', {
			id,
			type: 'buy',
			date: '2024-01-10',
			accountId: 'rrsp',
			securityId: 'vti',
			quantity: '10',
			price: '100',
			commission: '',
			fxRate: '1.35',
			note: ''
		});

		expect(refusalText(result)).toMatch(/in TFSA below zero/);
	});

	it('refuses deleting a buy that a later sell needs', async () => {
		await buy();
		await sell({ date: '2024-02-01', quantity: '4' });

		expect(
			refusalText(await post('deleteTransaction', { id: await idOf({ type: 'buy' }) }))
		).toMatch(/below zero/);
		expect(await listTransactions()).toHaveLength(2);
	});
});

describe('editing and deleting', () => {
	it('recomputes the holding and the realized gain after an edit', async () => {
		await buy({ fxRate: '1.3' });
		await sell({ date: '2024-02-01', quantity: '4', price: '120', fxRate: '1.4' });
		expect(await listTransactions()).toMatchObject([
			{ type: 'sell', realizedNative: '80', realizedCad: '152' },
			{ type: 'buy', realizedNative: null }
		]);

		// Correct the buy's price to 110: average 110 / 143, so the sell gains 40 / 100.
		const result = await post('updateTransaction', {
			id: await idOf({ type: 'buy' }),
			type: 'buy',
			date: '2024-01-10',
			accountId: 'tfsa',
			securityId: 'vti',
			quantity: '10',
			price: '110',
			commission: '',
			fxRate: '1.3',
			note: 'corrected'
		});

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await listTransactions()).toMatchObject([
			{ type: 'sell', realizedNative: '40', realizedCad: '100' },
			{ type: 'buy', price: '110', note: 'corrected' }
		]);
		expect(await listHoldings()).toMatchObject([
			{ quantity: '6', averageCostNative: '110', costNative: '660', costCad: '858' }
		]);
	});

	it('recomputes the holding after a delete, and drops it once nothing is held', async () => {
		await buy();
		await buy({ date: '2024-02-01', quantity: '5', price: '130' });

		await post('deleteTransaction', { id: await idOf({ date: '2024-02-01' }) });
		expect(await listHoldings()).toMatchObject([{ quantity: '10', costNative: '1000' }]);

		await post('deleteTransaction', { id: await idOf({ date: '2024-01-10' }) });
		expect(await listHoldings()).toEqual([]);
	});

	it.each(['updateTransaction', 'deleteTransaction'] as const)(
		"%s refuses another user's Transaction with a 404",
		async (action) => {
			const db = state.db as ReturnType<typeof createTestDb>;
			db.insert(investmentTransaction)
				.values({
					id: 'their-buy',
					userId: OTHER_USER.id,
					accountId: 'theirs',
					securityId: 'vti',
					type: 'buy',
					date: '2024-01-01',
					entryOrder: 1,
					quantity: '1',
					price: '1',
					fxRate: '1'
				})
				.run();

			const result = await post(action, {
				id: 'their-buy',
				type: 'buy',
				date: '2024-01-01',
				accountId: 'tfsa',
				securityId: 'vti',
				quantity: '1',
				price: '1',
				commission: '',
				fxRate: '1',
				note: ''
			});

			expect(result).toMatchObject({ status: 404, data: { form: { message: { type: 'error' } } } });
			expect(await listHoldings(OTHER_USER)).toMatchObject([{ quantity: '1' }]);
		}
	);
});

describe('the tracked securities cap', () => {
	const tickers = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

	beforeEach(() => {
		for (const t of tickers) addSecurity(t.toLowerCase(), t);
	});

	it('blocks a buy of a 7th security with a reason', async () => {
		for (const t of tickers.slice(0, 6)) await buy({ securityId: t.toLowerCase() });

		const result = await buy({ securityId: 'g' });

		expect(result).toMatchObject({ status: 409 });
		expect(result.data?.form.message?.text).toMatch(/already track 6 securities/);
		expect(await listHoldings()).toHaveLength(6);
	});

	it('still allows more of a held security, a second account, and a sell at the cap', async () => {
		for (const t of tickers.slice(0, 6)) await buy({ securityId: t.toLowerCase() });

		expect((await buy({ securityId: 'a', date: '2024-02-01' })).status).toBeUndefined();
		expect((await buy({ securityId: 'a', accountId: 'rrsp' })).status).toBeUndefined();
		expect(
			(await sell({ securityId: 'a', quantity: '20', date: '2024-03-01' })).status
		).toBeUndefined();
	});

	it('blocks an edit that switches a buy to a 7th security, but allows a swap', async () => {
		for (const t of tickers.slice(0, 6)) await buy({ securityId: t.toLowerCase() });
		await buy({ securityId: 'a', accountId: 'rrsp' });
		const switchToG = async (match: Partial<Row>, accountId: string) =>
			post('updateTransaction', {
				id: await idOf(match),
				type: 'buy',
				date: '2024-01-10',
				accountId,
				securityId: 'g',
				quantity: '10',
				price: '100',
				commission: '',
				fxRate: '1.35',
				note: ''
			});

		// A stays held in the TFSA, so G would be a 7th.
		const blocked = await switchToG({ ticker: 'A', accountName: 'RRSP' }, 'rrsp');
		expect(blocked.status).toBe(409);
		expect(blocked.data?.form.message?.text).toMatch(/already track 6 securities/);

		// B's only buy becomes G: still six.
		expect((await switchToG({ ticker: 'B' }, 'tfsa')).status).toBeUndefined();
		expect((await listHoldings()).map((h) => h.ticker)).toContain('G');
	});

	it('allows a 7th once one is sold out', async () => {
		for (const t of tickers.slice(0, 6)) await buy({ securityId: t.toLowerCase() });
		await sell({ securityId: 'a', date: '2024-02-01' });

		expect((await buy({ securityId: 'g', date: '2024-03-01' })).status).toBeUndefined();
	});
});

describe('load', () => {
	it('shows a load error instead of failing the page when the database is unavailable', async () => {
		state.db = undefined;
		const run = load as unknown as (e: unknown) => Promise<{ loadError?: string }>;
		const runDashboard = loadDashboard as unknown as (
			e: unknown
		) => Promise<{ loadError?: string }>;

		expect(await run(loadEvent('/transactions'))).toMatchObject({ loadError: expect.any(String) });
		expect(await runDashboard(loadEvent('/dashboard'))).toMatchObject({
			loadError: expect.any(String)
		});
	});
});
