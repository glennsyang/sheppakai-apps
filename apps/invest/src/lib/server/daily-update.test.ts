import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import type { Security } from '#lib/securities.js';
import {
	dailyUpdateRunQueries,
	alertQueries,
	priceQueries,
	providerCallCountQueries,
	splitQueries
} from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { logger } from '#lib/server/logger.js';

import { type AlertEmail, type AlertNotifier, type AlertPush, writeAlert } from './alerts';
import { backfillNewSecurity, runDailyUpdate } from './daily-update';
import { createAlphaVantageAdapter } from './market-data/alphavantage';
import { createFakeAdapter } from './market-data/fake';
import avDailyVti from './market-data/fixtures/alphavantage/daily_vti.json';
import avDailyXeqt from './market-data/fixtures/alphavantage/daily_xeqt_trt.json';
import avUnknownSymbol from './market-data/fixtures/alphavantage/err_unknown_symbol.json';
import avFxUsdcad from './market-data/fixtures/alphavantage/fx_usdcad.json';
import { createMarketData } from './market-data/seam';
import type { MarketDataAdapter, MarketDataResult, ProviderSplit } from './market-data/types';
import { writeSplit } from './splits';
import { watchlistForUser, writeWatch } from './watchlist';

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

/** A notifier that records what it was asked to send, or throws on every send when `failing`. */
function notifier({ failing = false } = {}) {
	const sent = {
		emails: [] as AlertEmail[],
		pushes: [] as (AlertPush & { userId: string })[]
	};
	const value: AlertNotifier = {
		email: async (message) => {
			if (failing) throw new Error('delivery failed');
			sent.emails.push(message);
		},
		push: async (userId, message) => {
			if (failing) throw new Error('delivery failed');
			sent.pushes.push({ userId, ...message });
		}
	};
	return { notifier: value, sent };
}

function run(
	marketDataAdapter: MarketDataAdapter,
	{ dailyLimit = 20, now = NOW, alertNotifier = notifier().notifier } = {}
) {
	return runDailyUpdate({
		notifier: alertNotifier,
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

/** Adds the Security to the watchlist (no target price) on NOW's date. */
function watch(security: Security) {
	writeWatch(
		TEST_USER.id,
		{
			kind: 'create',
			values: { securityId: security.id, targetPrice: '', note: '', alsoAlert: false }
		},
		{ maxTracked: 6, today: '2026-12-03' }
	);
}

describe('runDailyUpdate', () => {
	it('fetches the closes of a watched security and fills its baseline', async () => {
		db().insert(schema.security).values(SHOP).run();
		watch(SHOP);
		const { adapter: fake, calls } = adapter();

		await run(fake);

		expect(calls).toContain('SHOP 2000-01-01..2026-12-03');
		expect(watchlistForUser(TEST_USER.id, '2026-12-03')).toMatchObject([
			{ baselineDate: '2026-12-03', changeSinceAdded: '0' }
		]);
	});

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

	it('fills the baseline of a watchlist entry added before the closes arrived', async () => {
		db().insert(schema.security).values(SHOP).run();
		watch(SHOP);

		await backfillNewSecurity(SHOP, fakeMarketData);

		const [entry] = watchlistForUser(TEST_USER.id, '2026-12-03');
		expect(entry.baselineClose).not.toBeNull();
		expect(entry.baselineDate! <= '2026-12-03').toBe(true);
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

describe('splits in the Daily update', () => {
	/** A Sunday: the one day of the week the run fetches splits. */
	const SUNDAY = new Date('2026-12-06T03:00:00Z');

	/** Every split row of the Security, as `exDate ratio source status`, oldest first. */
	const stored = (security: Security) =>
		db()
			.select()
			.from(schema.securitySplit)
			.all()
			.filter((s) => s.securityId === security.id)
			.toSorted((a, b) => a.exDate.localeCompare(b.exDate) || a.source.localeCompare(b.source))
			.map((s) => `${s.exDate} ${s.numerator}/${s.denominator} ${s.source} ${s.status}`);

	const splitsOf = (splits: ProviderSplit[]) => (): Promise<MarketDataResult<ProviderSplit[]>> =>
		Promise.resolve({ kind: 'ok', value: splits });

	it('fetches splits only on Sundays, before the closes, counting each as a series', async () => {
		hold(AAPL);

		expect(await run(adapter().adapter)).toMatchObject({ series: 2 });
		expect(stored(AAPL)).toEqual([]);

		expect(await run(adapter().adapter, { now: SUNDAY })).toEqual({
			outcome: 'ok',
			series: 3,
			failedSeries: 0,
			stoppedBy: null
		});
		expect(stored(AAPL)).toEqual([
			'2014-06-09 7/1 provider applied',
			'2020-08-31 4/1 provider applied'
		]);
	});

	it('applies whole-number ratios and holds any other as a pending split with no effect', async () => {
		hold(SHOP);
		const { adapter: a } = adapter({
			getSplits: splitsOf([
				{ exDate: '2026-01-05', numerator: 3, denominator: 2 },
				{ exDate: '2026-03-02', numerator: 1.05, denominator: 1 }
			])
		});

		await run(a, { now: SUNDAY });

		expect(stored(SHOP)).toEqual([
			'2026-01-05 3/2 provider applied',
			'2026-03-02 1.05/1 provider pending'
		]);
		// 10 bought in 2025 × 3/2; the pending 1.05 changes nothing.
		expect(splitQueries.applied(db()).map((s) => s.exDate)).toEqual(['2026-01-05']);
	});

	it('holds a whole-number split as pending when applying it would take a holding below zero', async () => {
		hold(SHOP);
		db()
			.insert(schema.investmentTransaction)
			.values({
				userId: TEST_USER.id,
				accountId: 'acct',
				securityId: SHOP.id,
				type: 'sell',
				date: '2026-02-02',
				entryOrder: 9,
				quantity: '5',
				price: '100',
				fxRate: '1'
			})
			.run();
		const { adapter: a } = adapter({
			getSplits: splitsOf([{ exDate: '2026-01-05', numerator: 1, denominator: 10 }])
		});

		await run(a, { now: SUNDAY });

		expect(stored(SHOP)).toEqual(['2026-01-05 1/10 provider pending']);
	});

	it('neither overwrites nor re-inserts a split the user edited or deleted', async () => {
		hold(AAPL);
		await run(adapter().adapter, { now: SUNDAY });
		const [early, late] = splitQueries.forSecurities().filter((s) => s.securityId === AAPL.id);
		if (!early || !late) throw new Error('expected two splits');

		expect(writeSplit(TEST_USER.id, { kind: 'delete', id: early.id })).toMatchObject({ ok: true });
		expect(
			writeSplit(TEST_USER.id, {
				kind: 'update',
				id: late.id,
				values: { securityId: AAPL.id, exDate: '2020-09-01', numerator: '5', denominator: '1' }
			})
		).toMatchObject({ ok: true });
		await run(adapter().adapter, { now: new Date('2026-12-13T03:00:00Z') });

		expect(stored(AAPL)).toEqual([
			'2014-06-09 7/1 provider dismissed',
			'2020-08-31 4/1 provider dismissed',
			'2020-09-01 5/1 user applied'
		]);
	});

	it('skips an ex-date the user already added a split for', async () => {
		hold(AAPL);
		expect(
			writeSplit(TEST_USER.id, {
				kind: 'create',
				values: { securityId: AAPL.id, exDate: '2020-08-31', numerator: '4', denominator: '1' }
			})
		).toMatchObject({ ok: true });

		await run(adapter().adapter, { now: SUNDAY });

		expect(stored(AAPL)).toEqual([
			'2014-06-09 7/1 provider applied',
			'2020-08-31 4/1 user applied'
		]);
	});

	describe('a split whose ex-date the provider moves', () => {
		const NEXT_SUNDAY = new Date('2026-12-13T03:00:00Z');
		const twoForOne = (exDate: string) => ({ exDate, numerator: 2, denominator: 1 });

		it('replaces the one stored at the old date, so it applies once', async () => {
			hold(SHOP);
			await run(adapter({ getSplits: splitsOf([twoForOne('2026-12-10')]) }).adapter, {
				now: SUNDAY
			});

			await run(adapter({ getSplits: splitsOf([twoForOne('2026-12-17')]) }).adapter, {
				now: NEXT_SUNDAY
			});

			expect(stored(SHOP)).toEqual(['2026-12-17 2/1 provider applied']);
		});

		it('keeps the old row, holding the new one as pending, when sells entered since depend on it', async () => {
			hold(SHOP);
			await run(adapter({ getSplits: splitsOf([twoForOne('2026-12-10')]) }).adapter, {
				now: SUNDAY
			});
			// 20 held after the split; a sell of 15 before the new date would go below zero.
			db()
				.insert(schema.investmentTransaction)
				.values({
					userId: TEST_USER.id,
					accountId: 'acct',
					securityId: SHOP.id,
					type: 'sell',
					date: '2026-12-11',
					entryOrder: 9,
					quantity: '15',
					price: '50',
					fxRate: '1'
				})
				.run();

			await run(adapter({ getSplits: splitsOf([twoForOne('2026-12-17')]) }).adapter, {
				now: NEXT_SUNDAY
			});

			expect(stored(SHOP)).toEqual([
				'2026-12-10 2/1 provider applied',
				'2026-12-17 2/1 provider pending'
			]);
		});

		it('keeps a stored split the provider stops reporting with nothing near it to replace it', async () => {
			hold(SHOP);
			await run(adapter({ getSplits: splitsOf([twoForOne('2026-12-10')]) }).adapter, {
				now: SUNDAY
			});

			await run(adapter({ getSplits: splitsOf([]) }).adapter, { now: NEXT_SUNDAY });
			await run(adapter({ getSplits: splitsOf([twoForOne('2027-03-01')]) }).adapter, {
				now: new Date('2026-12-20T03:00:00Z')
			});

			expect(stored(SHOP)).toEqual([
				'2026-12-10 2/1 provider applied',
				'2027-03-01 2/1 provider applied'
			]);
		});

		it('holds one near a split the user entered as pending, never applying the same split twice', async () => {
			hold(SHOP);
			writeSplit(TEST_USER.id, {
				kind: 'create',
				values: { securityId: SHOP.id, exDate: '2026-12-10', numerator: '2', denominator: '1' }
			});

			await run(adapter({ getSplits: splitsOf([twoForOne('2026-12-17')]) }).adapter, {
				now: SUNDAY
			});

			expect(stored(SHOP)).toEqual([
				'2026-12-10 2/1 user applied',
				'2026-12-17 2/1 provider pending'
			]);
		});

		it('leaves a split the user dismissed alone when the provider moves it', async () => {
			hold(SHOP);
			await run(
				adapter({
					getSplits: splitsOf([{ exDate: '2026-12-10', numerator: 1.05, denominator: 1 }])
				}).adapter,
				{
					now: SUNDAY
				}
			);
			const [pending] = splitQueries.forSecurities();
			if (!pending) throw new Error('expected a pending split');
			writeSplit(TEST_USER.id, { kind: 'dismiss', id: pending.id });

			await run(
				adapter({
					getSplits: splitsOf([{ exDate: '2026-12-17', numerator: 1.05, denominator: 1 }])
				}).adapter,
				{ now: NEXT_SUNDAY }
			);

			expect(stored(SHOP)).toEqual([
				'2026-12-10 1.05/1 provider dismissed',
				'2026-12-17 1.05/1 provider pending'
			]);
		});
	});

	it('stores a newly picked Security’s splits with its closes', async () => {
		db().insert(schema.security).values(SHOP).run();

		await backfillNewSecurity(SHOP, () =>
			createMarketData({
				adapter: createFakeAdapter(),
				dailyLimit: 20,
				counter: providerCallCountQueries
			})
		);

		expect(stored(SHOP)).toEqual(['2022-06-29 10/1 provider applied']);
	});
});

describe('alerts in the Daily update', () => {
	/** An adapter whose closes for every Security are `rows`. */
	const closes = (rows: Record<string, string>) =>
		adapter({
			getCloses: () =>
				Promise.resolve({
					kind: 'ok',
					value: Object.entries(rows).map(([date, close]) => ({ date, close }))
				})
		}).adapter;

	/** Arms an Alert on `security` as of 2026-11-26, the newest stored close then being `close`. */
	function arm(
		security: Security,
		direction: 'at_or_above' | 'at_or_below',
		price: string,
		close = '150'
	) {
		priceQueries.upsertCloses(security.id, [{ date: '2026-11-26', close }]);
		const result = writeAlert(
			TEST_USER.id,
			{ kind: 'create', values: { securityId: security.id, direction, price } },
			{ maxTracked: 6, today: '2026-11-26' }
		);
		expect(result).toMatchObject({ ok: true, met: null });
	}

	const listed = () => alertQueries.listForUser(TEST_USER.id);

	it('fires on a cross-and-recover during missed days, recording that close', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_below', '140');
		const { notifier: n, sent } = notifier();

		await run(
			closes({
				'2026-11-27': '145',
				'2026-11-30': '138.5',
				'2026-12-01': '139',
				'2026-12-02': '146',
				'2026-12-03': '150'
			}),
			{ alertNotifier: n }
		);

		expect(listed()).toMatchObject([
			{ state: 'fired', firedDate: '2026-11-30', firedClose: '138.5' }
		]);
		expect(sent.emails).toHaveLength(1);
		expect(sent.emails[0]).toMatchObject({ to: TEST_USER.email });
		expect(sent.emails[0].lines.join('\n')).toContain('SHOP closed at $138.50');
		expect(sent.pushes).toEqual([
			{
				userId: TEST_USER.id,
				title: 'SHOP price alert fired',
				body: expect.stringContaining('SHOP closed at $138.50'),
				url: `/securities/${SHOP.id}`,
				tag: expect.any(String)
			}
		]);
	});

	it('stops checking a fired alert until it is re-armed', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_below', '140');
		await run(closes({ '2026-11-30': '130' }));
		const { notifier: n, sent } = notifier();

		await run(closes({ '2026-12-01': '120' }), {
			alertNotifier: n,
			now: new Date('2026-12-04T03:00:00Z')
		});

		expect(listed()).toMatchObject([
			{ state: 'fired', firedDate: '2026-11-30', firedClose: '130' }
		]);
		expect(sent).toEqual({ emails: [], pushes: [] });
	});

	it('does not fire a re-armed alert again on the close it fired on', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_below', '140');
		await run(closes({ '2026-11-30': '130' }));
		const [alert] = listed();
		expect(
			writeAlert(
				TEST_USER.id,
				{ kind: 'rearm', id: alert.id },
				{ maxTracked: 6, today: '2026-12-03' }
			)
		).toMatchObject({ ok: true, met: null });
		const { notifier: n, sent } = notifier();

		await run(closes({}), { alertNotifier: n, now: new Date('2026-12-04T03:00:00Z') });
		expect(listed()).toMatchObject([{ state: 'armed' }]);
		expect(sent).toEqual({ emails: [], pushes: [] });

		await run(closes({ '2026-12-01': '135' }), { now: new Date('2026-12-05T03:00:00Z') });
		expect(listed()).toMatchObject([{ state: 'fired', firedDate: '2026-12-01' }]);
	});

	it('only checks closes after the last one checked', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_above', '200');
		await run(closes({ '2026-11-30': '160' }));
		// A provider correction of an already-checked day doesn't fire it.
		await run(closes({ '2026-11-30': '205', '2026-12-01': '170' }), {
			now: new Date('2026-12-04T03:00:00Z')
		});

		expect(listed()).toMatchObject([{ state: 'armed' }]);
	});

	it('compares across an ex-date in split-adjusted terms, keeping the close unadjusted', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_above', '200');
		// From 11-30 one share is two: the alert's 200 is 100 in post-split terms.
		expect(
			writeSplit(TEST_USER.id, {
				kind: 'create',
				values: { securityId: SHOP.id, exDate: '2026-11-30', numerator: '2', denominator: '1' }
			})
		).toMatchObject({ ok: true });

		await run(closes({ '2026-11-27': '190', '2026-11-30': '95', '2026-12-01': '101' }));

		expect(listed()).toMatchObject([
			{ state: 'fired', firedDate: '2026-12-01', firedClose: '101' }
		]);
	});

	it('lists every fired alert in the one email, and pushes each one opening its security', async () => {
		hold(SHOP, AAPL);
		arm(SHOP, 'at_or_below', '140');
		arm(AAPL, 'at_or_below', '135');
		const { notifier: n, sent } = notifier();

		await run(closes({ '2026-11-30': '130' }), { alertNotifier: n });

		expect(listed().map((a) => a.state)).toEqual(['fired', 'fired']);
		expect(sent.emails).toHaveLength(1);
		expect(sent.emails[0].subject).toBe('[Sheppakai Invest] 2 price alerts fired');
		expect(sent.emails[0].lines.join('\n')).toMatch(/AAPL[\s\S]*SHOP/);
		expect(sent.pushes.map(({ userId, url }) => ({ userId, url }))).toEqual([
			{ userId: TEST_USER.id, url: `/securities/${AAPL.id}` },
			{ userId: TEST_USER.id, url: `/securities/${SHOP.id}` }
		]);
	});

	it('pushes to exactly the users it emails: each owner gets only their own alerts', async () => {
		const BO = { id: 'user-b', name: 'Bo', email: 'bo@example.com' };
		db()
			.insert(schema.user)
			.values({ ...BO, emailVerified: true })
			.run();
		hold(SHOP, AAPL);
		arm(SHOP, 'at_or_below', '140');
		priceQueries.upsertCloses(AAPL.id, [{ date: '2026-11-26', close: '150' }]);
		expect(
			writeAlert(
				BO.id,
				{ kind: 'create', values: { securityId: AAPL.id, direction: 'at_or_below', price: '135' } },
				{ maxTracked: 6, today: '2026-11-26' }
			)
		).toMatchObject({ ok: true });
		const { notifier: n, sent } = notifier();

		await run(closes({ '2026-11-30': '130' }), { alertNotifier: n });

		const emailed = sent.emails.map((e) => e.to).sort();
		expect(emailed).toEqual([TEST_USER.email, BO.email].sort());
		expect(sent.pushes.map(({ userId, url }) => ({ userId, url }))).toEqual([
			{ userId: BO.id, url: `/securities/${AAPL.id}` },
			{ userId: TEST_USER.id, url: `/securities/${SHOP.id}` }
		]);
	});

	it('sends nothing on a quiet day', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_below', '140');
		const { notifier: n, sent } = notifier();

		await run(closes({ '2026-11-30': '141' }), { alertNotifier: n });

		expect(sent).toEqual({ emails: [], pushes: [] });
	});

	it('keeps the alert fired and reports to Sentry when delivery fails', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_below', '140');
		const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
		const { notifier: n } = notifier({ failing: true });

		const summary = await run(closes({ '2026-11-30': '130' }), { alertNotifier: n });

		expect(summary.outcome).toBe('ok');
		expect(listed()).toMatchObject([{ state: 'fired', firedClose: '130' }]);
		expect(error).toHaveBeenCalledWith(
			'Failed to send the price alert email',
			expect.any(Error),
			expect.anything()
		);
		expect(error).toHaveBeenCalledWith(
			'Failed to send the price alert push',
			expect.any(Error),
			expect.anything()
		);
		error.mockRestore();
	});

	it('skips a channel that is off', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_below', '140');
		const { notifier: n, sent } = notifier();

		await run(closes({ '2026-11-30': '130' }), { alertNotifier: { ...n, push: null } });

		expect(sent.emails).toHaveLength(1);
	});

	it('checks stored closes even when the provider refused every call', async () => {
		hold(SHOP);
		arm(SHOP, 'at_or_below', '140');
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-27', close: '139' }]);
		vi.spyOn(logger, 'error').mockImplementation(() => {});

		const summary = await run(
			adapter({ getCloses: fail('authFailed'), getFxRates: fail('authFailed') }).adapter
		);

		expect(summary.stoppedBy).toBe('authFailed');
		expect(listed()).toMatchObject([{ state: 'fired', firedDate: '2026-11-27' }]);
		vi.restoreAllMocks();
	});
});

describe('several Market data providers in the Daily update', () => {
	const failing = adapter({
		getCloses: fail('rateLimited'),
		getFxRates: fail('rateLimited'),
		getSplits: fail('rateLimited')
	}).adapter;

	function runWith(first: MarketDataAdapter, second: MarketDataAdapter) {
		return runDailyUpdate({
			notifier: notifier().notifier,
			marketData: createMarketData({
				providers: [
					{ name: 'eodhd', adapter: first, dailyLimit: 20 },
					{ name: 'backup', adapter: second, dailyLimit: 20 }
				],
				counter: providerCallCountQueries,
				now: () => NOW
			}),
			now: () => NOW
		});
	}

	function latestFailures() {
		return db().select().from(schema.dailyUpdateRun).get()?.failures;
	}

	it('fetches a series from the next provider when the first is rate limited', async () => {
		hold(SHOP);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const backup = adapter();

		const summary = await runWith(failing, backup.adapter);

		expect(summary).toEqual({ outcome: 'ok', series: 2, failedSeries: 0, stoppedBy: null });
		expect(backup.calls).toEqual(['USDCAD 2026-11-25..2026-12-03', 'SHOP 2026-11-26..2026-12-03']);
		expect(priceQueries.lastCloseDate(SHOP.id)).toBe('2026-12-03');
		expect(latestFailures()).toEqual([]);
	});

	it('backfills an empty series from the first provider only', async () => {
		hold(SHOP);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const backup = adapter();

		const summary = await runWith(failing, backup.adapter);

		expect(backup.calls).toEqual(['USDCAD 2026-11-25..2026-12-03']);
		expect(priceQueries.lastCloseDate(SHOP.id)).toBeUndefined();
		expect(summary).toMatchObject({ outcome: 'partial', failedSeries: 1 });
	});

	it('carries on past a Backfill the first provider can’t serve, while another provider can', async () => {
		hold(AAPL, SHOP);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const backup = adapter();

		const summary = await runWith(failing, backup.adapter);

		// AAPL (empty) is a Backfill, first provider only; SHOP comes after it.
		expect(backup.calls).toEqual(['USDCAD 2026-11-25..2026-12-03', 'SHOP 2026-11-26..2026-12-03']);
		expect(priceQueries.lastCloseDate(SHOP.id)).toBe('2026-12-03');
		expect(summary).toEqual({ outcome: 'partial', series: 3, failedSeries: 1, stoppedBy: null });
	});

	it('stops the run once every provider is out of calls', async () => {
		hold(AAPL, SHOP);
		priceQueries.upsertCloses(AAPL.id, [{ date: '2026-11-26', close: '230' }]);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const backup = adapter({ getCloses: fail('rateLimited') });

		const summary = await runWith(failing, backup.adapter);

		// Both refuse AAPL's closes, so SHOP's are never asked for.
		expect(backup.calls).toEqual(['USDCAD 2026-11-25..2026-12-03', 'AAPL 2026-11-26..2026-12-03']);
		expect(summary).toEqual({
			outcome: 'partial',
			series: 3,
			failedSeries: 2,
			stoppedBy: 'rateLimited'
		});
	});

	it('spends the first provider’s Sunday calls on splits, which only it serves, and the closes go to the next', async () => {
		hold(AAPL, SHOP);
		priceQueries.upsertCloses(AAPL.id, [{ date: '2026-11-26', close: '230' }]);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const SUNDAY = new Date('2026-12-06T03:00:00Z');
		const eodhd = adapter();
		const backup = adapter();

		const summary = await runDailyUpdate({
			notifier: notifier().notifier,
			marketData: createMarketData({
				providers: [
					// USD/CAD and both splits use up EODHD's day.
					{ name: 'eodhd', adapter: eodhd.adapter, dailyLimit: 3 },
					{ name: 'backup', adapter: backup.adapter, dailyLimit: 20 }
				],
				counter: providerCallCountQueries,
				now: () => SUNDAY
			}),
			now: () => SUNDAY
		});

		expect(summary).toEqual({ outcome: 'ok', series: 5, failedSeries: 0, stoppedBy: null });
		expect(backup.calls).toEqual(['AAPL 2026-11-26..2026-12-06', 'SHOP 2026-11-26..2026-12-06']);
		expect(db().select().from(schema.securitySplit).all().length).toBeGreaterThan(0);
	});

	it('records which providers were tried for each failed series, and why each failed', async () => {
		hold(SHOP, AAPL);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertCloses(AAPL.id, [{ date: '2026-11-26', close: '230' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const backup = adapter({
			getCloses: (security, from, to) =>
				security.ticker === 'AAPL'
					? fail<{ date: string; close: string }[]>('notSupported')()
					: createFakeAdapter().getCloses(security, from, to)
		});

		const summary = await runWith(failing, backup.adapter);

		expect(summary).toMatchObject({ outcome: 'partial', failedSeries: 1 });
		expect(latestFailures()).toEqual([
			{
				series: 'AAPL.US',
				attempts: [
					{ provider: 'eodhd', kind: 'rateLimited', detail: 'test' },
					{ provider: 'backup', kind: 'notSupported', detail: 'test' }
				]
			}
		]);
	});

	it('records the series a stopped run never reached with no attempts', async () => {
		hold(SHOP);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);

		await runWith(failing, failing);

		expect(latestFailures()).toEqual([
			{
				series: 'USD/CAD',
				attempts: [
					{ provider: 'eodhd', kind: 'rateLimited', detail: 'test' },
					{ provider: 'backup', kind: 'rateLimited', detail: 'test' }
				]
			},
			{ series: 'SHOP.TSX', attempts: [] }
		]);
	});

	it('reports a provider that refused our key even when the next one served', async () => {
		hold(SHOP);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const reported = vi.spyOn(logger, 'error');

		const summary = await runWith(
			adapter({ getFxRates: fail('authFailed') }).adapter,
			adapter().adapter
		);

		expect(summary).toMatchObject({ outcome: 'ok', stoppedBy: null });
		expect(reported).toHaveBeenCalledWith(
			'Market data provider refused our API key',
			undefined,
			expect.objectContaining({ provider: 'eodhd' })
		);
	});
});

describe('Alpha Vantage as the fallback in the Daily update', () => {
	const XEQT: Security = { ...SHOP, id: 'sec-xeqt', ticker: 'XEQT', type: 'etf' };
	const VTI: Security = { ...AAPL, id: 'sec-vti', ticker: 'VTI', type: 'etf' };

	/** Alpha Vantage's recorded payloads, by request; anything else is its unknown-symbol body. */
	async function alphaVantageFetch(input: string | URL | Request) {
		const url = new URL(input instanceof Request ? input.url : input);
		const replies: Record<string, unknown> = {
			'TIME_SERIES_DAILY XEQT.TRT': avDailyXeqt,
			'TIME_SERIES_DAILY VTI': avDailyVti,
			'FX_DAILY null': avFxUsdcad
		};
		const key = `${url.searchParams.get('function')} ${url.searchParams.get('symbol')}`;
		return new Response(JSON.stringify(replies[key] ?? avUnknownSymbol));
	}

	it('stores closes and USD/CAD from Alpha Vantage when EODHD is rate limited, and names it in the run record', async () => {
		hold(XEQT, VTI, SHOP);
		priceQueries.upsertCloses(XEQT.id, [{ date: '2026-11-26', close: '44' }]);
		priceQueries.upsertCloses(VTI.id, [{ date: '2026-11-25', close: '353' }]);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-11-26', close: '150' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-11-25', rate: '1.4' }]);
		const eodhd = adapter({
			getCloses: fail('rateLimited'),
			getFxRates: fail('rateLimited')
		}).adapter;

		const summary = await runDailyUpdate({
			notifier: notifier().notifier,
			marketData: createMarketData({
				providers: [
					{ name: 'eodhd', adapter: eodhd, dailyLimit: 20 },
					{
						name: 'alphavantage',
						adapter: createAlphaVantageAdapter({
							apiKey: 'av-key',
							fetch: alphaVantageFetch,
							minIntervalMs: 0
						}),
						dailyLimit: 25
					}
				],
				counter: providerCallCountQueries,
				now: () => NOW
			}),
			now: () => NOW
		});

		expect(summary).toEqual({ outcome: 'partial', series: 4, failedSeries: 1, stoppedBy: null });
		expect(priceQueries.closes(XEQT.id).at(-1)).toEqual({ date: '2026-12-03', close: '44.76' });
		expect(priceQueries.lastCloseDate(VTI.id)).toBe('2026-12-03');
		expect(priceQueries.fxRates('USD').at(-1)).toEqual({ date: '2026-12-03', rate: '1.4265' });
		// SHOP.TRT is no Alpha Vantage symbol in the recordings: the record names both providers.
		expect(db().select().from(schema.dailyUpdateRun).get()?.failures).toEqual([
			{
				series: 'SHOP.TSX',
				attempts: [
					{ provider: 'eodhd', kind: 'rateLimited', detail: 'test' },
					expect.objectContaining({ provider: 'alphavantage', kind: 'notSupported' })
				]
			}
		]);
	});
});
