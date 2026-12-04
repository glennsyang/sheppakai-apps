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
vi.mock('#lib/utils/dates.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/utils/dates.js')>()),
	todayInAppTimeZone: () => '2026-12-02'
}));

import { priceQueries } from '#lib/server/db/queries/index.js';
import { investmentAccount, investmentTransaction, security } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { load } from './+page.server';

type Loaded = Exclude<Awaited<ReturnType<typeof load>>, void>;

// `load` is auto-wrapped by @sentry/sveltekit, which reads `event.request` / `event.route`.
async function loadDashboard() {
	const run = load as unknown as (e: unknown) => Promise<Loaded>;
	return run({
		locals: { user: TEST_USER },
		request: new Request('https://invest.example.com/dashboard'),
		url: new URL('https://invest.example.com/dashboard'),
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
});
