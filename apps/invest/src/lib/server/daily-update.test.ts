import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import type { Security } from '#lib/securities.js';
import {
	dailyUpdateRunQueries,
	priceQueries,
	providerCallCountQueries
} from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { logger } from '#lib/server/logger.js';

import { backfillNewSecurity, runDailyUpdate } from './daily-update';
import { createFakeAdapter } from './market-data/fake';
import { createMarketData } from './market-data/seam';
import type { MarketDataAdapter, MarketDataResult } from './market-data/types';

type TestDb = ReturnType<typeof createTestDb>;

const NOW = new Date('2026-12-03T03:00:00Z');

const SHOP: Security = {
	id: 'sec-shop',
	ticker: 'SHOP',
	market: 'TSX',
	name: 'Shopify Inc',
	type: 'stock',
	currency: 'CAD',
	isin: null
};
const AAPL: Security = { ...SHOP, id: 'sec-aapl', ticker: 'AAPL', market: 'US', currency: 'USD' };
const VOO: Security = { ...SHOP, id: 'sec-voo', ticker: 'VOO', market: 'US', currency: 'USD' };

function db(): TestDb {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set in beforeEach
	return state.db as TestDb;
}

/** Stores the Securities and a Buy of each, so each is a Tracked security. */
function hold(...securities: Security[]) {
	db().insert(schema.security).values(securities).run();
	securities.forEach((security, i) => {
		db()
			.insert(schema.investmentTransaction)
			.values({
				userId: TEST_USER.id,
				accountId: 'acct',
				securityId: security.id,
				type: 'buy',
				date: '2025-06-02',
				entryOrder: i + 1,
				quantity: '10',
				price: '100',
				fxRate: security.currency === 'CAD' ? '1' : '1.35'
			})
			.run();
	});
}

/** The fake adapter, with any operation overridden and every closes / FX call recorded. */
function adapter(overrides: Partial<MarketDataAdapter> = {}) {
	const fake = { ...createFakeAdapter(), ...overrides };
	const calls: string[] = [];
	const recorded: MarketDataAdapter = {
		...fake,
		getCloses: (security, from, to) => {
			calls.push(`${security.ticker} ${from}..${to}`);
			return fake.getCloses(security, from, to);
		},
		getFxRates: (base, quote, from, to) => {
			calls.push(`${base}${quote} ${from}..${to}`);
			return fake.getFxRates(base, quote, from, to);
		}
	};
	return { adapter: recorded, calls };
}

function run(marketDataAdapter: MarketDataAdapter, { dailyLimit = 20, now = NOW } = {}) {
	return runDailyUpdate({
		marketData: createMarketData({
			adapter: marketDataAdapter,
			dailyLimit,
			counter: providerCallCountQueries,
			now: () => now
		}),
		now: () => now
	});
}

const fail =
	<T>(kind: 'notSupported' | 'rateLimited' | 'authFailed' | 'unavailable') =>
	(): Promise<MarketDataResult<T>> =>
		Promise.resolve({ kind, detail: 'test' });

beforeEach(() => {
	state.db = createTestDb();
	db()
		.insert(schema.investmentAccount)
		.values({ id: 'acct', userId: TEST_USER.id, name: 'TFSA', type: 'tfsa', baseCurrency: 'CAD' })
		.run();
});

describe('runDailyUpdate', () => {
	it('catches up every series from its last stored date after several missed days', async () => {
		hold(SHOP, AAPL);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertCloses(AAPL.id, [{ date: '2026-11-27', close: '230' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const { adapter: a, calls } = adapter();

		const summary = await run(a);

		expect(calls).toEqual([
			'USDCAD 2026-11-25..2026-12-03',
			'AAPL 2026-11-27..2026-12-03',
			'SHOP 2026-11-26..2026-12-03'
		]);
		expect(priceQueries.closes(SHOP.id).map((c) => c.date)).toEqual([
			'2026-11-26',
			'2026-11-27',
			'2026-11-30',
			'2026-12-01',
			'2026-12-02',
			'2026-12-03'
		]);
		expect(priceQueries.lastCloseDate(AAPL.id)).toBe('2026-12-03');
		expect(priceQueries.fxRates('USD').map((r) => r.date)).toEqual([
			'2026-11-25',
			'2026-11-26',
			'2026-11-27',
			'2026-11-28',
			'2026-11-29',
			'2026-11-30',
			'2026-12-01',
			'2026-12-02',
			'2026-12-03'
		]);
		expect(summary).toEqual({ outcome: 'ok', series: 3, failedSeries: 0, stoppedBy: null });
	});
	it('backfills a series with nothing stored from the floor, keeping what the provider offers', async () => {
		hold(VOO);
		const { adapter: a, calls } = adapter();

		await run(a);

		expect(calls).toEqual(['USDCAD 2000-01-01..2026-12-03', 'VOO 2000-01-01..2026-12-03']);
		// The fake, like EODHD's free plan, offers one year.
		expect(priceQueries.closes(VOO.id)[0]?.date).toBe('2025-12-03');
		expect(priceQueries.fxRates('USD')[0]?.date).toBe('2025-12-03');
	});

	it('fetches nothing for a Security sold out of', async () => {
		hold(SHOP);
		db()
			.insert(schema.investmentTransaction)
			.values({
				userId: TEST_USER.id,
				accountId: 'acct',
				securityId: SHOP.id,
				type: 'sell',
				date: '2025-07-02',
				entryOrder: 9,
				quantity: '10',
				price: '120',
				fxRate: '1'
			})
			.run();
		const { adapter: a, calls } = adapter();

		expect(await run(a)).toMatchObject({ series: 1 });
		expect(calls).toEqual(['USDCAD 2000-01-01..2026-12-03']);
	});

	it.each(['notSupported', 'unavailable'] as const)(
		'skips a series answering %s and carries on, for a partial run',
		async (kind) => {
			hold(AAPL, SHOP);
			const { adapter: a } = adapter({
				getCloses: (security, from, to) =>
					security.ticker === 'AAPL'
						? fail<{ date: string; close: string }[]>(kind)()
						: createFakeAdapter().getCloses(security, from, to)
			});

			const summary = await run(a);

			expect(summary).toEqual({ outcome: 'partial', series: 3, failedSeries: 1, stoppedBy: null });
			expect(priceQueries.lastCloseDate(AAPL.id)).toBeUndefined();
			expect(priceQueries.lastCloseDate(SHOP.id)).toBe('2026-12-03');
		}
	);

	it('stops calling the provider for the rest of the run when rate limited', async () => {
		hold(AAPL, SHOP, VOO);
		const { adapter: a, calls } = adapter({
			getCloses: (security, from, to) =>
				security.ticker === 'AAPL'
					? fail<{ date: string; close: string }[]>('rateLimited')()
					: createFakeAdapter().getCloses(security, from, to)
		});

		const summary = await run(a);

		expect(calls).toEqual(['USDCAD 2000-01-01..2026-12-03', 'AAPL 2000-01-01..2026-12-03']);
		expect(summary).toEqual({
			outcome: 'partial',
			series: 4,
			failedSeries: 3,
			stoppedBy: 'rateLimited'
		});
	});

	it('stops when the local call budget runs out', async () => {
		hold(AAPL, SHOP);
		const { adapter: a, calls } = adapter();

		const summary = await run(a, { dailyLimit: 2 });

		expect(calls).toEqual(['USDCAD 2000-01-01..2026-12-03', 'AAPL 2000-01-01..2026-12-03']);
		expect(summary).toMatchObject({
			outcome: 'partial',
			failedSeries: 1,
			stoppedBy: 'rateLimited'
		});
	});

	it('stops fetching and fails the run when the provider refuses the key', async () => {
		hold(AAPL, SHOP);
		const { adapter: a, calls } = adapter({ getFxRates: fail('authFailed') });
		const reported = vi.spyOn(logger, 'error');

		const summary = await run(a);

		// logger.error reports to Sentry.
		expect(reported).toHaveBeenCalledWith(
			'Market data provider refused our API key',
			undefined,
			expect.objectContaining({ series: 'USD/CAD', kind: 'authFailed' })
		);
		expect(calls).toEqual(['USDCAD 2000-01-01..2026-12-03']);
		expect(summary).toEqual({
			outcome: 'failed',
			series: 3,
			failedSeries: 3,
			stoppedBy: 'authFailed'
		});
	});

	it('fails the run when no series could be updated', async () => {
		const { adapter: a } = adapter({ getFxRates: fail('unavailable') });

		expect(await run(a)).toMatchObject({ outcome: 'failed', failedSeries: 1, stoppedBy: null });
	});

	it('records the run and prunes records older than 30 days', async () => {
		const { adapter: a } = adapter({ getFxRates: fail('unavailable') });
		await run(a, { now: new Date('2026-10-01T03:00:00Z') });
		await run(a, { now: new Date('2026-11-10T03:00:00Z') });

		await run(adapter().adapter);

		expect(db().select().from(schema.dailyUpdateRun).all()).toEqual([
			expect.objectContaining({ startedAt: new Date('2026-11-10T03:00:00Z'), outcome: 'failed' }),
			expect.objectContaining({ startedAt: NOW, outcome: 'ok', failedSeries: 0 })
		]);
		expect(dailyUpdateRunQueries.latest()).toEqual({
			finishedAt: NOW,
			outcome: 'ok',
			failedSeries: 0
		});
	});
	it('records a failed run when the update throws, and rethrows', async () => {
		hold(SHOP);
		const { adapter: a } = adapter();
		vi.spyOn(priceQueries, 'upsertFxRates').mockImplementationOnce(() => {
			throw new Error('disk full');
		});

		await expect(run(a)).rejects.toThrow('disk full');

		expect(dailyUpdateRunQueries.latest()).toEqual({
			finishedAt: NOW,
			outcome: 'failed',
			failedSeries: 2
		});
	});
});

describe('backfillNewSecurity', () => {
	const fakeMarketData = () =>
		createMarketData({
			adapter: createFakeAdapter(),
			dailyLimit: 20,
			counter: providerCallCountQueries
		});

	it('stores a newly picked Security’s closes without waiting for the next Daily update', async () => {
		db().insert(schema.security).values(SHOP).run();

		await backfillNewSecurity(SHOP, fakeMarketData);

		expect(priceQueries.closes(SHOP.id).length).toBeGreaterThan(200);
	});

	it('stops at the newest close already stored, so the new Security never gets ahead of the rest', async () => {
		// Picked after the US close but before the next Daily update: the others still end on the
		// 27th, and a close for any later day would move the dashboard's latest trading date for all.
		db().insert(schema.security).values([SHOP, AAPL]).run();
		priceQueries.upsertCloses(AAPL.id, [{ date: '2026-11-27', close: '230' }]);

		await backfillNewSecurity(SHOP, fakeMarketData);

		expect(priceQueries.lastCloseDate(SHOP.id)).toBe('2026-11-27');
	});

	it('never rejects, even when storing fails', async () => {
		// No `security` row: the close insert breaks its foreign key.
		await expect(backfillNewSecurity(SHOP, fakeMarketData)).resolves.toBeUndefined();
	});

	it('never rejects when the provider can’t be reached', async () => {
		const broken = () => {
			throw new Error('MARKET_DATA_PROVIDER=eodhd needs EODHD_API_KEY');
		};

		await expect(backfillNewSecurity(SHOP, broken)).resolves.toBeUndefined();
	});
});
