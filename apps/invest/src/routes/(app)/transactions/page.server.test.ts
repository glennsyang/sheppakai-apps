import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MarketData } from '#lib/server/market-data/types.js';

const state = vi.hoisted(() => ({
	db: undefined as unknown,
	marketData: undefined as unknown as MarketData
}));
// The cap tests below count to 6, whatever MAX_TRACKED_SECURITIES the environment sets.
vi.mock('$app/env/private', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	MAX_TRACKED_SECURITIES: 6,
	AI_ANALYSIS_PROVIDER: 'fake'
}));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/market-data/index.js', () => ({ getMarketData: () => state.marketData }));
vi.mock('#lib/server/daily-update.js', () => ({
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
	securitySplit,
	user as userTable
} from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { createFakeAdapter } from '#lib/server/market-data/fake.js';
import { createMarketData } from '#lib/server/market-data/seam.js';
import { writeWatch } from '#lib/server/watchlist.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { load as loadAccountsPage } from '../accounts/+page.server';
import { load as loadDashboard } from '../dashboard/+page.server';
import { actions, load } from './+page.server';

type Row = {
	id: string;
	note: string | null;
	type: string;
	amount: string;
	withholdingTax: string;
	date: string;
	accountName: string;
	ticker: string | null;
	cashTo?: string | null;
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
	) => Promise<{ valuation: { rows: HoldingRow[] } | null; loadError?: string }>;
	return (await run(loadEvent('/dashboard', user))).valuation?.rows ?? [];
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

/** A Dividend of 12.5 USD net from VTI in the TFSA on 2024-03-15 at 1.36; override any field. */
function dividend(fields: Record<string, string> = {}) {
	return post('createDividend', {
		date: '2024-03-15',
		accountId: 'tfsa',
		securityId: 'vti',
		amount: '12.5',
		withholdingTax: '',
		fxRate: '1.36',
		note: '',
		...fields
	});
}

type DividendsTab = {
	rows: {
		date: string;
		ticker: string;
		accountName: string;
		amount: string;
		withholdingTax: string;
		currency: string;
		cad: string;
	}[];
	months: { month: string; cad: string }[];
	thisYear: string;
	last12Months: string;
};

async function dividendsTab(user = TEST_USER) {
	const run = loadDashboard as unknown as (
		e: unknown
	) => Promise<{ dividends: DividendsTab; loadError?: string }>;
	return (await run(loadEvent('/dashboard', user))).dividends;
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
			expect.objectContaining({
				accountName: 'TFSA',
				ticker: 'VTI',
				market: 'US',
				currency: 'USD',
				quantity: '10',
				costNative: '1005',
				costCad: '1356.75'
			})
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

describe('cash', () => {
	it('saves a Buy that takes Cash below zero; Cash is shown, never refused', async () => {
		(state.db as ReturnType<typeof createTestDb>)
			.update(investmentAccount)
			.set({ cashStartDate: '2024-01-01', cashStartAmount: '25' })
			.where(eq(investmentAccount.id, 'tfsa'))
			.run();

		const result = await buy();

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await listTransactions()).toHaveLength(1);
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

	it('counts a split: a sell of the post-split shares is allowed, one more is refused', async () => {
		(state.db as ReturnType<typeof createTestDb>)
			.insert(securitySplit)
			.values({
				securityId: 'vti',
				exDate: '2024-02-01',
				numerator: '2',
				denominator: '1',
				source: 'user',
				status: 'applied'
			})
			.run();
		await buy({ date: '2024-01-10', quantity: '10' });

		expect(refusalText(await sell({ date: '2024-03-01', quantity: '20.5' }))).toMatch(/20 held/);
		expect(await sell({ date: '2024-03-01', quantity: '20' })).toMatchObject({
			form: { message: { type: 'success' } }
		});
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
			{ quantity: '6', costNative: '660', costCad: '858' }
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

	it('counts watched securities toward the cap', async () => {
		for (const t of tickers.slice(0, 5)) {
			writeWatch(
				TEST_USER.id,
				{
					kind: 'create',
					values: { securityId: t.toLowerCase(), targetPrice: '', note: '', alsoAlert: false }
				},
				{ maxTracked: 6, today: '2024-01-01' }
			);
		}
		await buy({ securityId: 'f' });

		const result = await buy({ securityId: 'g' });

		expect(result).toMatchObject({ status: 409 });
		expect(result.data?.form.message?.text).toMatch(/already track 6 securities/);
		// Buying a watched security tracks nothing new.
		expect((await buy({ securityId: 'a' })).status).toBeUndefined();
	});

	it('allows a 7th once one is sold out', async () => {
		for (const t of tickers.slice(0, 6)) await buy({ securityId: t.toLowerCase() });
		await sell({ securityId: 'a', date: '2024-02-01' });

		expect((await buy({ securityId: 'g', date: '2024-03-01' })).status).toBeUndefined();
	});
});

describe('dividends', () => {
	/** The error text of a 409 refusal, or `null` for any other outcome. */
	function refusalText(result: Awaited<ReturnType<typeof dividend>>) {
		const message = result.data?.form.message;
		return result.status === 409 && message?.type === 'error' ? message.text : null;
	}

	it('records a Dividend that the list and the Dividends tab show, in CAD at its own rate', async () => {
		await buy();
		const result = await dividend({ withholdingTax: '2.2', note: 'Q1' });

		expect(result).toMatchObject({
			form: { message: { type: 'success', text: 'Dividend saved.' } }
		});
		expect(await listTransactions()).toMatchObject([
			{ type: 'dividend', amount: '12.5', withholdingTax: '2.2', note: 'Q1' },
			{ type: 'buy' }
		]);
		expect((await dividendsTab()).rows).toEqual([
			{
				id: expect.any(String),
				date: '2024-03-15',
				ticker: 'VTI',
				market: 'US',
				accountId: 'tfsa',
				securityId: 'vti',
				accountName: 'TFSA',
				amount: '12.5',
				withholdingTax: '2.2',
				currency: 'USD',
				cad: '17'
			}
		]);
	});

	it('refuses a Dividend with no Buy of the security in that account', async () => {
		await buy({ accountId: 'rrsp' });

		expect(refusalText(await dividend())).toMatch(
			/no buy of VTI in TFSA on or before Mar 15, 2024/
		);
		expect(await listTransactions()).toHaveLength(1);
	});

	it('refuses a Dividend dated before the first Buy', async () => {
		await buy({ date: '2024-04-01' });

		expect(refusalText(await dividend())).toMatch(/no buy of VTI/);
	});

	it('allows a Dividend after a sell-out: quantity is not checked', async () => {
		await buy();
		await sell({ date: '2024-02-01' });

		expect((await dividend()).status).toBeUndefined();
	});

	it('refuses deleting the only Buy a Dividend needs', async () => {
		await buy();
		await dividend();

		expect(
			refusalText(await post('deleteTransaction', { id: await idOf({ type: 'buy' }) }))
		).toMatch(/no buy of VTI in TFSA/);
	});

	it.each([
		['amount', { amount: '' }],
		['amount', { amount: '0' }],
		['amount', { amount: '1.12345' }],
		['withholdingTax', { withholdingTax: '-1' }],
		['fxRate', { fxRate: '' }],
		['date', { date: '2024-13-01' }]
	])('refuses a bad %s with a 400', async (field, fields) => {
		await buy();
		const result = await dividend(fields);

		expect(result.status).toBe(400);
		expect(result.data?.form.errors[field]).toBeDefined();
	});

	it('edits and deletes a Dividend like other Transactions', async () => {
		await buy();
		await dividend();
		const id = await idOf({ type: 'dividend' });

		const result = await post('updateDividend', {
			id,
			date: '2024-03-20',
			accountId: 'tfsa',
			securityId: 'vti',
			amount: '10',
			withholdingTax: '1.5',
			fxRate: '1.4',
			note: 'fixed'
		});
		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect((await dividendsTab()).rows).toMatchObject([
			{ date: '2024-03-20', amount: '10', withholdingTax: '1.5', cad: '14' }
		]);

		await post('deleteTransaction', { id });
		expect((await dividendsTab()).rows).toEqual([]);
	});

	it('stores the FX rate of a CAD security as 1', async () => {
		await buy({ securityId: 'xeqt', price: '30' });
		await dividend({ securityId: 'xeqt', amount: '3.3', fxRate: '1.4' });

		expect((await dividendsTab()).rows).toMatchObject([{ cad: '3.3' }]);
	});

	it.each([
		['updateDividend', { amount: '1', withholdingTax: '' }],
		['updateTransaction', { type: 'buy', quantity: '1', price: '1', commission: '' }]
	] as const)(
		'%s refuses switching a Transaction between Dividend and Buy/Sell',
		async (action, fields) => {
			await buy();
			await dividend();
			const other = action === 'updateDividend' ? 'buy' : 'dividend';

			const result = await post(action, {
				id: await idOf({ type: other }),
				date: '2024-03-15',
				accountId: 'tfsa',
				securityId: 'vti',
				fxRate: '1.36',
				note: '',
				...fields
			});

			expect(result.status).toBe(409);
			expect(result.data?.form.message?.text).toMatch(/can't become a buy or sell/);
		}
	);

	describe('the Dividends tab', () => {
		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['Date'] });
			vi.setSystemTime(new Date('2025-02-14T18:00:00Z'));
		});
		afterEach(() => vi.useRealTimers());

		it('buckets the last 6 months in CAD and totals this year and the last 12 months', async () => {
			await buy({ date: '2024-01-02' });
			await buy({ date: '2024-01-02', securityId: 'xeqt', price: '30' });
			await dividend({ date: '2024-02-15', amount: '100', fxRate: '1' }); // 13 months back
			await dividend({ date: '2024-12-31', amount: '10', fxRate: '1.4' });
			await dividend({ date: '2025-01-02', securityId: 'xeqt', amount: '5' });
			await dividend({ date: '2025-02-03', amount: '2', fxRate: '1.5' });

			expect(await dividendsTab()).toMatchObject({
				months: [
					{ month: '2024-09', cad: '0' },
					{ month: '2024-10', cad: '0' },
					{ month: '2024-11', cad: '0' },
					{ month: '2024-12', cad: '14' },
					{ month: '2025-01', cad: '5' },
					{ month: '2025-02', cad: '3' }
				],
				thisYear: '8',
				last12Months: '22'
			});
		});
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

describe('Cash transactions', () => {
	/** The TFSA gets $25 of Cash from 2026-12-15. */
	beforeEach(() => {
		const db = state.db as ReturnType<typeof createTestDb>;
		db.update(investmentAccount)
			.set({ cashStartDate: '2026-12-15', cashStartAmount: '25' })
			.where(eq(investmentAccount.id, 'tfsa'))
			.run();
	});

	async function tfsaCash() {
		const run = loadAccountsPage as unknown as (
			e: unknown
		) => Promise<{ accounts: { id: string; cash: string | null }[] }>;
		const { accounts } = await run(loadEvent('/accounts'));
		return accounts.find((a) => a.id === 'tfsa')?.cash;
	}

	function addCash(
		type: 'deposit' | 'withdrawal' | 'cash_correction',
		amount: string,
		date = '2026-12-16'
	) {
		const db = state.db as ReturnType<typeof createTestDb>;
		const order = db.select().from(investmentTransaction).all().length + 1;
		// A Cash correction's stored amount is its difference; the tests below post the Cash it sets.
		db.insert(investmentTransaction)
			.values({
				userId: TEST_USER.id,
				accountId: 'tfsa',
				securityId: null,
				type,
				date,
				entryOrder: order,
				quantity: '0',
				price: '0',
				amount,
				fxRate: '1'
			})
			.run();
	}

	function editCash(id: string, fields: Record<string, string>, user = TEST_USER) {
		return post(
			'updateCashTransaction',
			{
				id,
				type: 'deposit',
				date: '2026-12-16',
				accountId: 'tfsa',
				amount: '10',
				note: '',
				...fields
			},
			user
		);
	}

	it('lists them with their type and Account and no Security; a Cash correction with the Cash it set', async () => {
		addCash('deposit', '25');
		addCash('withdrawal', '5', '2026-12-17');
		addCash('cash_correction', '-0.02', '2026-12-18');

		expect(await listTransactions()).toMatchObject([
			{
				type: 'cash_correction',
				accountName: 'TFSA',
				ticker: null,
				amount: '-0.02',
				cashTo: '44.98'
			},
			{ type: 'withdrawal', accountName: 'TFSA', ticker: null, amount: '5', cashTo: null },
			{ type: 'deposit', accountName: 'TFSA', ticker: null, amount: '25', cashTo: null }
		]);
	});

	it('shows no Cash it set for a Cash correction dated before the cash start, which no longer counts', async () => {
		addCash('cash_correction', '5');
		const db = state.db as ReturnType<typeof createTestDb>;
		db.update(investmentAccount)
			.set({ cashStartDate: '2026-12-17', cashStartAmount: '40' })
			.where(eq(investmentAccount.id, 'tfsa'))
			.run();

		expect(await listTransactions()).toMatchObject([{ type: 'cash_correction', cashTo: null }]);
		expect(await tfsaCash()).toBe('40');
	});

	it('leaves them out of Holdings', async () => {
		addCash('deposit', '25');

		expect(await listHoldings()).toEqual([]);
	});

	it('edits a Deposit, which moves Cash', async () => {
		addCash('deposit', '25');

		const result = await editCash(await idOf({ type: 'deposit' }), { amount: '30' });

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await tfsaCash()).toBe('55');
	});

	it('edits a Cash correction to set a new amount, recording the new difference', async () => {
		addCash('deposit', '25');
		addCash('cash_correction', '-0.02', '2026-12-18');
		addCash('withdrawal', '5', '2026-12-19');

		const result = await editCash(await idOf({ type: 'cash_correction' }), {
			type: 'cash_correction',
			date: '2026-12-18',
			amount: '60'
		});

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await listTransactions()).toMatchObject([
			{ type: 'withdrawal' },
			{ type: 'cash_correction', amount: '10', cashTo: '60' },
			{ type: 'deposit' }
		]);
		expect(await tfsaCash()).toBe('55');
	});

	it('refuses editing a Cash correction to a date before the cash start, with a 409', async () => {
		addCash('cash_correction', '5');

		const result = await editCash(await idOf({ type: 'cash_correction' }), {
			type: 'cash_correction',
			date: '2026-12-01'
		});

		expect(result.status).toBe(409);
		expect(await tfsaCash()).toBe('30');
	});

	it.each([
		['a Deposit into a Withdrawal', 'updateCashTransaction', { type: 'withdrawal' }],
		[
			'a Deposit into a Buy',
			'updateTransaction',
			{ type: 'buy', securityId: 'vti', quantity: '1', price: '1', commission: '', fxRate: '1' }
		]
	] as const)('refuses turning %s, with a 409', async (_, action, fields) => {
		addCash('deposit', '25');

		const result = await post(action, {
			id: await idOf({ type: 'deposit' }),
			date: '2026-12-16',
			accountId: 'tfsa',
			amount: '10',
			note: '',
			...fields
		});

		expect(result.status).toBe(409);
		expect(result.data?.form.message?.text).toMatch(/deposit can't become/);
		expect(await tfsaCash()).toBe('50');
	});

	it('refuses editing a Buy as a Cash transaction, with a 409', async () => {
		await buy();

		const result = await editCash(await idOf({ type: 'buy' }), {});

		expect(result.status).toBe(409);
	});

	it('edits a Withdrawal, which moves Cash', async () => {
		addCash('withdrawal', '5');

		const result = await editCash(await idOf({ type: 'withdrawal' }), {
			type: 'withdrawal',
			amount: '7.5'
		});

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await tfsaCash()).toBe('17.5');
	});

	it.each([
		['Deposit', 'deposit', '10'],
		['Cash correction', 'cash_correction', '-3']
	] as const)('deletes a %s, which undoes its effect on Cash', async (_, type, amount) => {
		addCash(type, amount);

		const result = await post('deleteTransaction', { id: await idOf({ type }) });

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await listTransactions()).toEqual([]);
		expect(await tfsaCash()).toBe('25');
	});

	it('deletes a Withdrawal, which gives the Cash back', async () => {
		addCash('withdrawal', '5');

		const result = await post('deleteTransaction', { id: await idOf({ type: 'withdrawal' }) });

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await listTransactions()).toEqual([]);
		expect(await tfsaCash()).toBe('25');
	});

	it("refuses another user's Cash transaction with a 404", async () => {
		addCash('deposit', '25');

		const result = await editCash(await idOf({ type: 'deposit' }), {}, OTHER_USER);

		expect(result.status).toBe(404);
		expect(await tfsaCash()).toBe('50');
	});
});
