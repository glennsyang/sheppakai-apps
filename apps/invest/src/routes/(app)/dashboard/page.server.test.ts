import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/market-data/index.js', () => ({ getMarketData: () => ({}) }));
vi.mock('#lib/server/daily-update.js', () => ({ backfillNewSecurity: vi.fn<() => void>() }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));
vi.mock('#lib/utils/dates.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/utils/dates.js')>()),
	todayInAppTimeZone: () => '2026-12-02'
}));

import { checkArmedAlerts, writeAlert } from '#lib/server/alerts.js';
import { NOTHING_SAVED, saveAppSettings } from '#lib/server/app-settings.js';
import { alertQueries, dailyUpdateRunQueries, priceQueries } from '#lib/server/db/queries/index.js';
import {
	investmentAccount,
	investmentTransaction,
	security,
	securitySplit,
	watchlistEntry
} from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { actions, load } from './+page.server';

type Loaded = Exclude<Awaited<ReturnType<typeof load>>, void>;

// `load` is auto-wrapped by @sentry/sveltekit, which reads `event.request` / `event.route`.
async function loadDashboard(search = '') {
	const run = load as unknown as (e: unknown) => Promise<Loaded>;
	return run({
		locals: { user: TEST_USER },
		request: new Request(`https://invest.example.com/dashboard${search}`),
		url: new URL(`https://invest.example.com/dashboard${search}`),
		route: { id: '/(app)/dashboard' }
	});
}

let order = 0;
type Tx = Partial<typeof investmentTransaction.$inferInsert>;
function transaction(values: Tx & Pick<Tx, 'accountId' | 'securityId' | 'type' | 'date'>) {
	order += 1;
	(state.db as ReturnType<typeof createTestDb>)
		.insert(investmentTransaction)
		.values({
			userId: TEST_USER.id,
			entryOrder: order,
			quantity: '0',
			price: '0',
			fxRate: '1',
			...values
		} as typeof investmentTransaction.$inferInsert)
		.run();
}

beforeEach(() => {
	const db = createTestDb();
	state.db = db;
	db.insert(investmentAccount)
		.values([
			{ id: 'tfsa', userId: TEST_USER.id, name: 'TFSA', type: 'tfsa', baseCurrency: 'CAD' },
			{ id: 'rrsp', userId: TEST_USER.id, name: 'RRSP', type: 'rrsp', baseCurrency: 'USD' }
		])
		.run();
	db.insert(security)
		.values([
			{ id: 'xeqt', ticker: 'XEQT', market: 'TSX', name: 'XEQT', type: 'etf', currency: 'CAD' },
			{ id: 'vti', ticker: 'VTI', market: 'US', name: 'VTI', type: 'etf', currency: 'USD' },
			{ id: 'vfv', ticker: 'VFV', market: 'TSX', name: 'VFV', type: 'etf', currency: 'CAD' }
		])
		.run();

	// TFSA: XEQT with a dividend this year; VFV, never priced, with a sell last year.
	transaction({
		accountId: 'tfsa',
		securityId: 'xeqt',
		type: 'buy',
		date: '2026-01-05',
		quantity: '10',
		price: '30'
	});
	transaction({
		accountId: 'tfsa',
		securityId: 'xeqt',
		type: 'dividend',
		date: '2026-06-01',
		amount: '5'
	});
	transaction({
		accountId: 'tfsa',
		securityId: 'vfv',
		type: 'buy',
		date: '2025-02-01',
		quantity: '5',
		price: '100'
	});
	transaction({
		accountId: 'tfsa',
		securityId: 'vfv',
		type: 'sell',
		date: '2025-06-01',
		quantity: '1',
		price: '110'
	});
	// RRSP: VTI, part sold this year (realized 60 USD, 560 × 1.4 − 680 = 104 CAD).
	transaction({
		accountId: 'rrsp',
		securityId: 'vti',
		type: 'buy',
		date: '2025-03-01',
		quantity: '10',
		price: '250',
		fxRate: '1.36'
	});
	transaction({
		accountId: 'rrsp',
		securityId: 'vti',
		type: 'sell',
		date: '2026-03-01',
		quantity: '2',
		price: '280',
		fxRate: '1.4'
	});

	priceQueries.upsertCloses('xeqt', [
		{ date: '2026-12-01', close: '32' },
		{ date: '2026-12-02', close: '33' }
	]);
	priceQueries.upsertCloses('vti', [
		{ date: '2026-11-30', close: '290' },
		{ date: '2026-12-01', close: '300' },
		{ date: '2026-12-02', close: '310' }
	]);
	priceQueries.upsertFxRates('USD', [
		{ date: '2026-12-01', rate: '1.4' },
		{ date: '2026-12-02', rate: '1.41' }
	]);
});

describe('dashboard load', () => {
	it('values each Holding from its closes and USD/CAD, and rolls the portfolio up for the tiles', async () => {
		const data = await loadDashboard();
		if (!data.valuation) throw new Error(`no valuation: ${data.loadError}`);
		const { rows, accounts, portfolio, realizedCadThisYear } = data.valuation;

		expect(rows).toEqual([
			expect.objectContaining({
				accountName: 'RRSP',
				ticker: 'VTI',
				market: 'US',
				currency: 'USD',
				quantity: '8',
				latestClose: { date: '2026-12-02', close: '310', stale: false },
				valueNative: '2480',
				valueCad: '3496.8', // 2480 × 1.41
				todayNative: '80',
				todayCad: '136.8', // 8 × (310 × 1.41 − 300 × 1.4)
				totalReturnNative: { amount: '540', pct: '0.216' }, // 2480 + 60 − 2000, on 2500 bought
				totalReturnCad: expect.objectContaining({ amount: '880.8' }) // 3496.8 + 104 − 2720
			}),
			expect.objectContaining({
				accountName: 'TFSA',
				ticker: 'VFV',
				latestClose: null,
				valueCad: null
			}),
			expect.objectContaining({
				accountName: 'TFSA',
				ticker: 'XEQT',
				valueCad: '330',
				todayCad: '10',
				totalReturnCad: expect.objectContaining({ amount: '35' }) // 330 + 5 − 300
			})
		]);
		expect(accounts).toEqual([
			{ id: 'rrsp', name: 'RRSP', valueCad: '3496.8' },
			{ id: 'tfsa', name: 'TFSA', valueCad: '330' }
		]);
		expect(portfolio).toMatchObject({
			valueCad: '3826.8',
			todayCad: '146.8',
			investedCad: '3700', // 3400 VTI + 300 XEQT bought; VFV awaits a price
			totalReturnCad: '915.8',
			awaitingPrice: 1
		});
		// Last year's VFV sell isn't this year's.
		expect(realizedCadThisYear).toBe('104');
		expect(data.dividends?.thisYear).toBe('5');
	});

	it('charts Value and Cost on each close date from the Transactions, closes and USD/CAD', async () => {
		const data = await loadDashboard();

		// 11-30: VTI has no USD/CAD that old and XEQT no close, so nothing is valued and no point.
		// Cost is VTI's 2720 left after the March sell, XEQT's 300 and VFV's 400, though VFV never
		// has a close.
		expect(data.valueHistory).toEqual({
			daily: [
				// 8 × 300 × 1.4 + 10 × 32; VFV, never priced, makes every point partial.
				{ date: '2026-12-01', value: 3680, cost: 3420, partial: true },
				{ date: '2026-12-02', value: 3826.8, cost: 3420, partial: true } // the Value tile
			],
			weekly: [{ date: '2026-12-02', value: 3826.8, cost: 3420, partial: true }],
			// The first Transaction (2025-02-01) is older than the first stored close.
			earlierHistoryNotCharted: true
		});
	});

	it('marks a close older than the newest on its Market as stale', async () => {
		priceQueries.upsertCloses('vfv', [{ date: '2026-12-01', close: '120' }]);

		const data = await loadDashboard();
		if (!data.valuation) throw new Error(`no valuation: ${data.loadError}`);
		const vfv = data.valuation.rows.find((r: { ticker: string }) => r.ticker === 'VFV');
		expect(vfv?.latestClose).toEqual({ date: '2026-12-01', close: '120', stale: true });
	});

	it('counts shares bought on the latest close date from their price in Today', async () => {
		// 10 more XEQT at 32.50 on the 2nd: the first 10 move 32 → 33, the new 10 move 32.50 → 33.
		transaction({
			accountId: 'tfsa',
			securityId: 'xeqt',
			type: 'buy',
			date: '2026-12-02',
			quantity: '10',
			price: '32.5'
		});

		const data = await loadDashboard();
		if (!data.valuation) throw new Error(`no valuation: ${data.loadError}`);
		const xeqt = data.valuation.rows.find((r: { ticker: string }) => r.ticker === 'XEQT');
		expect(xeqt).toMatchObject({ quantity: '20', todayCad: '15' });
		expect(data.valuation.portfolio.todayCad).toBe('151.8'); // 136.8 VTI + 15
	});

	it('gives an Account whose Holdings all await a price no CAD value, never 0', async () => {
		(state.db as ReturnType<typeof createTestDb>)
			.insert(investmentAccount)
			.values({ id: 'fhsa', userId: TEST_USER.id, name: 'FHSA', type: 'fhsa', baseCurrency: 'CAD' })
			.run();
		transaction({
			accountId: 'fhsa',
			securityId: 'vfv',
			type: 'buy',
			date: '2026-02-01',
			quantity: '1',
			price: '100'
		});

		const data = await loadDashboard();
		expect(data.valuation?.accounts).toContainEqual({ id: 'fhsa', name: 'FHSA', valueCad: null });
	});

	it('stays fast with a year of daily closes for 6 Securities and weekly Transactions', async () => {
		const db = state.db as ReturnType<typeof createTestDb>;
		const ids = ['s1', 's2', 's3', 's4', 's5', 's6'];
		db.insert(security)
			.values(
				ids.map((id, i) => ({
					id,
					ticker: id.toUpperCase(),
					market: i % 2 === 0 ? ('TSX' as const) : ('US' as const),
					name: id,
					type: 'stock' as const,
					currency: i % 2 === 0 ? ('CAD' as const) : ('USD' as const)
				}))
			)
			.run();
		const days = Array.from({ length: 365 }, (_, i) =>
			new Date(Date.UTC(2025, 11, 3 + i)).toISOString().slice(0, 10)
		);
		for (const id of ids) {
			priceQueries.upsertCloses(
				id,
				days.map((date, i) => ({ date, close: String(100 + (i % 17)) }))
			);
			// A Buy every week of the year, in the TFSA.
			for (let i = 0; i < days.length; i += 7) {
				const date = days[i];
				if (date)
					transaction({
						accountId: 'tfsa',
						securityId: id,
						type: 'buy',
						date,
						quantity: '1',
						price: '100'
					});
			}
		}
		priceQueries.upsertFxRates(
			'USD',
			days.map((date) => ({ date, rate: '1.4' }))
		);

		const started = performance.now();
		const data = await loadDashboard();
		const elapsed = performance.now() - started;

		expect(data.valueHistory?.daily).toHaveLength(365);
		expect(elapsed).toBeLessThan(1000);
	});
});

describe('cash on the dashboard', () => {
	function setCashStart(id: string, date: string, amount: string) {
		(state.db as ReturnType<typeof createTestDb>)
			.update(investmentAccount)
			.set({ cashStartDate: date, cashStartAmount: amount })
			.where(sql`${investmentAccount.id} = ${id}`)
			.run();
	}

	it('shows no Cash total while no Account has a cash start', async () => {
		expect((await loadDashboard()).cash).toBeNull();
	});

	it('totals each Account’s Cash in CAD, a USD Account at the latest USD/CAD', async () => {
		setCashStart('tfsa', '2026-06-01', '25'); // + the 5 dividend that day = 30 CAD
		setCashStart('rrsp', '2026-03-01', '0'); // + the 2 × 280 sell = 560 USD × 1.41 = 789.6

		expect((await loadDashboard()).cash).toEqual({
			totalCad: '819.6',
			awaitingUsdCad: 0,
			uncountable: 0
		});
	});

	it('counts, never silently drops, a USD Account whose Cash can’t be worked out', async () => {
		setCashStart('tfsa', '2026-06-01', '25'); // 30 CAD
		setCashStart('rrsp', '2026-03-01', '0');
		// A CAD Security bought in the USD RRSP: no USD rate to convert its cost at.
		transaction({
			accountId: 'rrsp',
			securityId: 'xeqt',
			type: 'buy',
			date: '2026-04-01',
			quantity: '1',
			price: '30'
		});

		expect((await loadDashboard()).cash).toEqual({
			totalCad: '30',
			awaitingUsdCad: 0,
			uncountable: 1
		});
	});

	it('never changes Cost, Realized gain or Total return', async () => {
		const before = (await loadDashboard()).valuation;
		setCashStart('tfsa', '2024-01-01', '25');
		setCashStart('rrsp', '2024-01-01', '0');

		const after = (await loadDashboard()).valuation;
		expect(after).toEqual(before);
	});
});

describe('pending split cards', () => {
	/** A provider split of XEQT, pending unless `status` says otherwise. */
	function providerSplit(
		id: string,
		exDate: string,
		numerator: string,
		denominator: string,
		status: 'pending' | 'applied' = 'pending'
	) {
		(state.db as ReturnType<typeof createTestDb>)
			.insert(securitySplit)
			.values({
				id,
				securityId: 'xeqt',
				exDate,
				numerator,
				denominator,
				source: 'provider',
				status
			})
			.run();
	}

	const post = (action: 'acceptSplit' | 'dismissSplit', id: string) =>
		runAction(actions[action], actionEvent('/dashboard', action, { id }, { user: TEST_USER }));

	const xeqtQuantity = async () => {
		const data = await loadDashboard();
		return data.valuation?.rows.find((r: { ticker: string }) => r.ticker === 'XEQT')?.quantity;
	};

	it('shows each pending split, which has no effect until accepted', async () => {
		providerSplit('odd', '2026-06-02', '1.05', '1');

		const data = await loadDashboard();

		expect(data.pendingSplits).toEqual([
			expect.objectContaining({
				id: 'odd',
				ticker: 'XEQT',
				market: 'TSX',
				exDate: '2026-06-02',
				numerator: '1.05',
				denominator: '1'
			})
		]);
		expect(await xeqtQuantity()).toBe('10');
	});

	it('applies an accepted split to the Holdings and drops its card', async () => {
		providerSplit('odd', '2026-06-02', '1.05', '1');

		expect(await post('acceptSplit', 'odd')).toMatchObject({
			form: { message: { type: 'success' } }
		});

		expect(await xeqtQuantity()).toBe('10.5');
		expect((await loadDashboard()).pendingSplits).toEqual([]);
	});

	it('drops a dismissed split’s card, leaving the Holdings as they were', async () => {
		providerSplit('odd', '2026-06-02', '1.05', '1');

		expect(await post('dismissSplit', 'odd')).toMatchObject({
			form: { message: { type: 'success' } }
		});

		expect(await xeqtQuantity()).toBe('10');
		expect((await loadDashboard()).pendingSplits).toEqual([]);
	});

	it('refuses to accept a split that would take a Holding below zero', async () => {
		// 10 XEQT bought in January, 1-for-10 in June (1 held), then a sell of 5 in July.
		transaction({
			accountId: 'tfsa',
			securityId: 'xeqt',
			type: 'sell',
			date: '2026-07-02',
			quantity: '5',
			price: '30'
		});
		providerSplit('consolidation', '2026-06-02', '1', '10');

		const result = await post('acceptSplit', 'consolidation');

		expect(result).toMatchObject({ status: 409 });
		expect(await xeqtQuantity()).toBe('5');
	});

	it('answers 404 for a split that no longer exists', async () => {
		expect(await post('dismissSplit', 'gone')).toMatchObject({ status: 404 });
	});

	it('values a held Security across an applied split', async () => {
		// XEQT 2-for-1 on the latest close date: 20 shares × 33, against 10 × 32 the day before.
		providerSplit('two', '2026-12-02', '2', '1', 'applied');

		const data = await loadDashboard();
		const xeqt = data.valuation?.rows.find((r: { ticker: string }) => r.ticker === 'XEQT');

		expect(xeqt).toMatchObject({ quantity: '20', valueCad: '660', todayCad: '340' });
	});
});

describe('alerts on the dashboard', () => {
	const arm = (securityId: string, price: string) =>
		expect(
			writeAlert(
				TEST_USER.id,
				{ kind: 'create', values: { securityId, direction: 'at_or_above', price } },
				{ maxTracked: 6, today: '2026-11-20' }
			)
		).toMatchObject({ ok: true });

	/** A Daily update that started at `startedAt` and checked the stored closes. */
	function dailyUpdate(startedAt: Date) {
		checkArmedAlerts(startedAt);
		dailyUpdateRunQueries.insert({
			startedAt,
			finishedAt: startedAt,
			outcome: 'ok',
			failedSeries: 0
		});
	}

	it('shows only the alerts fired at the latest daily update, and a bell for each armed one', async () => {
		priceQueries.upsertCloses('vti', [{ date: '2026-11-30', close: '300' }]);
		priceQueries.upsertCloses('vfv', [{ date: '2026-11-30', close: '100' }]);
		arm('vti', '290');
		arm('vfv', '120');
		dailyUpdate(new Date('2026-12-01T03:00:00Z'));
		priceQueries.upsertCloses('vfv', [{ date: '2026-12-01', close: '125' }]);
		arm('xeqt', '1000');
		dailyUpdate(new Date('2026-12-02T03:00:00Z'));

		const data = await loadDashboard();

		expect(data.firedAlerts).toEqual([
			expect.objectContaining({
				ticker: 'VFV',
				firedDate: '2026-12-01',
				firedClose: '125',
				shownPrice: '120',
				splitAdjusted: false
			})
		]);
		expect(data.armedSecurityIds).toEqual(['xeqt']);
	});
});

describe('what could I buy on the watchlist', () => {
	function setCashStart(id: string, date: string, amount: string) {
		(state.db as ReturnType<typeof createTestDb>)
			.update(investmentAccount)
			.set({ cashStartDate: date, cashStartAmount: amount })
			.where(sql`${investmentAccount.id} = ${id}`)
			.run();
	}

	beforeEach(() => {
		(state.db as ReturnType<typeof createTestDb>)
			.insert(watchlistEntry)
			.values(
				['xeqt', 'vti', 'vfv'].map((securityId) => ({
					userId: TEST_USER.id,
					securityId,
					addedDate: '2026-12-01'
				}))
			)
			.run();
	});

	const couldBuyOf = (watchlist: { ticker: string; couldBuy: string | null }[]) =>
		Object.fromEntries(watchlist.map((w) => [w.ticker, w.couldBuy]));

	it('shows what the only Account with Cash buys, a USD Security at the latest USD/CAD', async () => {
		setCashStart('tfsa', '2026-12-01', '25');

		const loaded = await loadDashboard();

		expect(loaded.couldBuy).toEqual({
			accounts: [{ id: 'tfsa', name: 'TFSA' }],
			chosen: { id: 'tfsa', baseCurrency: 'CAD', cash: '25' }
		});
		// $25 at XEQT's $33; $25 ÷ 1.41 = $17.730496 USD at VTI's $310; VFV has no close.
		expect(couldBuyOf(loaded.watchlist)).toEqual({ VFV: null, VTI: '0.057195', XEQT: '0.757575' });
	});

	it('uses the Account picked, and shows nothing while none is', async () => {
		setCashStart('tfsa', '2026-12-01', '25');
		setCashStart('rrsp', '2026-12-01', '100');

		// Two Accounts with Cash: none is pre-selected.
		expect((await loadDashboard()).couldBuy.chosen).toBeNull();
		// $100 USD at VTI's $310; × 1.41 = $141 CAD at XEQT's $33.
		expect(couldBuyOf((await loadDashboard('?buyWith=rrsp')).watchlist)).toEqual({
			VFV: null,
			VTI: '0.32258',
			XEQT: '4.272727'
		});
		expect(couldBuyOf((await loadDashboard('?buyWith=nope')).watchlist)).toEqual({
			VFV: null,
			VTI: null,
			XEQT: null
		});
	});

	it('shows nothing while the Account’s Cash is below zero', async () => {
		setCashStart('tfsa', '2026-12-01', '25');
		transaction({ accountId: 'tfsa', type: 'withdrawal', date: '2026-12-01', amount: '30' });

		expect(couldBuyOf((await loadDashboard('?buyWith=tfsa')).watchlist).XEQT).toBeNull();
	});
});

describe('watchlist actions', () => {
	const post = (
		action: 'addWatch' | 'updateWatch' | 'removeWatch',
		fields: Record<string, string>
	) => runAction(actions[action], actionEvent('/dashboard', action, fields, { user: TEST_USER }));

	beforeEach(() => {
		const db = createTestDb();
		state.db = db;
		db.insert(security)
			.values({
				id: 'shop',
				ticker: 'SHOP',
				market: 'TSX',
				name: 'Shopify',
				type: 'stock',
				currency: 'CAD'
			})
			.run();
		priceQueries.upsertCloses('shop', [{ date: '2026-12-01', close: '150' }]);
	});

	it('adds a watch with "also alert me", arming the alert, and shows it on the tab', async () => {
		expect(
			await post('addWatch', {
				securityId: 'shop',
				targetPrice: '140',
				note: 'Dip',
				alsoAlert: 'true'
			})
		).toMatchObject({ form: { message: { type: 'success' } } });

		expect(alertQueries.armed()).toMatchObject([{ direction: 'at_or_below', price: '140' }]);
		expect((await loadDashboard()).watchlist).toMatchObject([
			{ ticker: 'SHOP', shownTarget: '140', note: 'Dip', shownBaseline: '150' }
		]);
	});

	it('refuses "also alert me" without a target price', async () => {
		expect(await post('addWatch', { securityId: 'shop', alsoAlert: 'true' })).toMatchObject({
			status: 400
		});
	});

	it('warns when the alert it arms is already met', async () => {
		expect(
			await post('addWatch', { securityId: 'shop', targetPrice: '160', alsoAlert: 'true' })
		).toMatchObject({ form: { message: { type: 'warning' } } });
	});

	it('edits and removes an entry', async () => {
		await post('addWatch', { securityId: 'shop', targetPrice: '140' });
		const [entry] = (await loadDashboard()).watchlist;

		expect(
			await post('updateWatch', { id: entry.id, targetPrice: '130', note: 'Lower' })
		).toMatchObject({ form: { message: { type: 'success' } } });
		expect((await loadDashboard()).watchlist).toMatchObject([
			{ shownTarget: '130', note: 'Lower' }
		]);

		expect(await post('removeWatch', { id: entry.id })).toMatchObject({
			form: { message: { type: 'success' } }
		});
		expect((await loadDashboard()).watchlist).toEqual([]);
	});

	it('still loads the watchlist when the holdings fail to load', async () => {
		await post('addWatch', { securityId: 'shop', targetPrice: '140' });
		(state.db as ReturnType<typeof createTestDb>).run(sql`drop table investment_transaction`);

		const data = await loadDashboard();

		expect(data.valuation).toBeNull();
		expect(data.loadError).toBeDefined();
		expect(data.watchlist).toMatchObject([{ ticker: 'SHOP', shownTarget: '140' }]);
		expect(data.securities).toHaveLength(1);
	});
});

describe('analyzing a watchlist entry', () => {
	const analyze = (id: string, runAgain?: 'true') =>
		runAction(
			actions.analyze,
			actionEvent('/dashboard', 'analyze', { id, runAgain }, { user: TEST_USER })
		);

	const saveProvider = (aiAnalysisProvider: 'off' | 'fake') =>
		saveAppSettings({ ...NOTHING_SAVED, aiAnalysisProvider }, TEST_USER.id);

	beforeEach(() => {
		saveProvider('fake');
		(state.db as ReturnType<typeof createTestDb>)
			.insert(watchlistEntry)
			.values({ id: 'watch', userId: TEST_USER.id, securityId: 'xeqt', addedDate: '2026-12-01' })
			.run();
	});

	it('answers the AI analysis for the dialog', async () => {
		expect((await loadDashboard()).aiAnalysisOn).toBe(true);
		expect(await analyze('watch')).toMatchObject({
			form: { message: { type: 'success' } },
			analysis: { day: '2026-12-02', stance: 'wait_for_target' }
		});
	});

	it('runs again up to the daily limit, then says it is reached', async () => {
		const first = await analyze('watch');
		expect(await analyze('watch')).toEqual(first);
		for (let i = 0; i < 4; i++) {
			expect(await analyze('watch', 'true')).toMatchObject({ analysis: { day: '2026-12-02' } });
		}

		expect(await analyze('watch', 'true')).toMatchObject({
			status: 429,
			data: {
				form: { message: { type: 'error', text: expect.stringContaining('limit of 5') } }
			}
		});
	});

	it('answers 404 for an entry that no longer exists', async () => {
		expect(await analyze('gone')).toMatchObject({
			status: 404,
			data: { form: { message: { type: 'error' } } }
		});
	});

	it('asks to try again when the run fails', async () => {
		(state.db as ReturnType<typeof createTestDb>).run(sql`drop table ai_analysis`);

		expect(await analyze('watch')).toMatchObject({
			status: 500,
			data: { form: { message: { type: 'error', text: "Couldn't analyze, try again" } } }
		});
	});

	it('refuses while the provider is off, and tells the page to hide the button', async () => {
		saveProvider('off');

		expect((await loadDashboard()).aiAnalysisOn).toBe(false);
		expect(await analyze('watch')).toMatchObject({
			status: 409,
			data: { form: { message: { type: 'error' } } }
		});
	});

	it('shows the saved AI analysis again once the provider is switched back on', async () => {
		const before = await analyze('watch');
		saveProvider('off');
		saveProvider('fake');

		expect((await loadDashboard()).aiAnalysisOn).toBe(true);
		expect(await analyze('watch')).toEqual(before);
	});

	it('shows each entry’s newest Stance and its day, unless the provider is off', async () => {
		expect((await loadDashboard()).stances).toEqual({});
		await analyze('watch');

		expect((await loadDashboard()).stances).toEqual({
			watch: { stance: 'wait_for_target', day: '2026-12-02', createdAt: expect.any(Date) }
		});
		saveProvider('off');
		expect((await loadDashboard()).stances).toEqual({});
	});

	it('still shows the Watchlist when the AI analyses can’t be read', async () => {
		(state.db as ReturnType<typeof createTestDb>).run(sql`drop table ai_analysis`);

		const data = await loadDashboard();

		expect(data.watchlistError).toBeUndefined();
		expect(data.watchlist).toHaveLength(1);
		expect(data.stances).toEqual({});
	});
});
