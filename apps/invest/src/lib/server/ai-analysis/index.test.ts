import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
const logError = vi.hoisted(() => vi.fn<(...args: unknown[]) => void>());
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/logger.js', () => ({ logger: { error: logError } }));

import type { Stance } from '#lib/ai-analysis.js';
import { NOTHING_SAVED, saveAppSettings } from '#lib/server/app-settings.js';
import { priceQueries } from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { writeWatch } from '#lib/server/watchlist.js';

import { createFakeAnalyst } from './fake';
import { aiAnalysisHistory, latestStances, runAiAnalysis } from './index';
import type { Analyst } from './types';

const TODAY = '2026-12-04';
const LIMITS = { maxTracked: 6, today: TODAY };

function db() {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set in beforeEach
	return state.db as ReturnType<typeof createTestDb>;
}

const savedRows = () => db().select().from(schema.aiAnalysis).all();

/** Watches SHOP with a $120 target and answers the entry's id. */
function watchShop(note = ''): string {
	const result = writeWatch(
		TEST_USER.id,
		{
			kind: 'create',
			values: { securityId: 'shop', targetPrice: '120', note, alsoAlert: false }
		},
		LIMITS
	);
	if (!result.ok) throw new Error(result.text);
	return result.id;
}

beforeEach(() => {
	logError.mockClear();
	state.db = createTestDb();
	db()
		.insert(schema.security)
		.values({
			id: 'shop',
			ticker: 'SHOP',
			market: 'TSX',
			name: 'Shopify Inc',
			type: 'stock',
			currency: 'CAD'
		})
		.run();
	priceQueries.upsertCloses('shop', [{ date: '2026-12-03', close: '150' }]);
});

describe('runAiAnalysis', () => {
	it('answers the analyst’s AI analysis, dated today, and saves it', async () => {
		const id = watchShop();

		const run = await runAiAnalysis(TEST_USER.id, id, {
			analyst: createFakeAnalyst(),
			today: TODAY
		});

		expect(run).toMatchObject({
			status: 'ok',
			analysis: { day: TODAY, stance: 'wait_for_target', confidence: 'medium' }
		});
		expect(savedRows()).toEqual([
			expect.objectContaining({
				userId: TEST_USER.id,
				watchlistEntryId: id,
				day: TODAY,
				stance: 'wait_for_target',
				sources: [{ title: expect.any(String), url: expect.stringMatching(/^https:/) }]
			})
		]);
	});

	it('shows the saved one again the same day without asking the analyst', async () => {
		const id = watchShop();
		const analyst = createFakeAnalyst();

		const first = await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });
		const second = await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });

		expect(second).toEqual(first);
		expect(analyst.requests).toHaveLength(1);
		expect(savedRows()).toHaveLength(1);
	});

	it('shares the run in progress when pressed twice, then can run again after it fails', async () => {
		const id = watchShop();
		const answers: PromiseWithResolvers<never>[] = [];
		const slow: Analyst = {
			model: 'slow',
			analyze: () => {
				const answer = Promise.withResolvers<never>();
				answers.push(answer);
				return answer.promise;
			}
		};

		const first = runAiAnalysis(TEST_USER.id, id, { analyst: slow, today: TODAY });
		const second = runAiAnalysis(TEST_USER.id, id, { analyst: slow, today: TODAY });
		await vi.waitFor(() => expect(answers).not.toHaveLength(0));
		answers[0]?.reject(new Error('timed out'));

		expect(await Promise.all([first, second])).toEqual([
			{ status: 'failed' },
			{ status: 'failed' }
		]);
		expect(answers).toHaveLength(1);
		const analyst = createFakeAnalyst();
		expect(await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY })).toMatchObject({
			status: 'ok'
		});
	});

	it('asks the analyst again the next day', async () => {
		const id = watchShop();
		const analyst = createFakeAnalyst();

		await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });
		const next = await runAiAnalysis(TEST_USER.id, id, { analyst, today: '2026-12-05' });

		expect(next).toMatchObject({ status: 'ok', analysis: { day: '2026-12-05' } });
		expect(analyst.requests).toHaveLength(2);
	});

	it('runs again when asked, and that one is then the saved one, even in the same second', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-04T20:00:00Z') });
		try {
			const id = watchShop();
			const analyst = createFakeAnalyst();
			const first = await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });

			const again = await runAiAnalysis(TEST_USER.id, id, {
				analyst,
				today: TODAY,
				runAgain: true
			});

			expect(analyst.requests).toHaveLength(2);
			expect(savedRows()).toHaveLength(2);
			expect(again).toMatchObject({ status: 'ok' });
			expect(again).not.toEqual(first);
			expect(await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY })).toEqual(again);
		} finally {
			vi.useRealTimers();
		}
	});

	it('joins a Run again in progress rather than showing the older saved one', async () => {
		const id = watchShop();
		const analyst = createFakeAnalyst();
		await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });

		const [again, analyze] = await Promise.all([
			runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY, runAgain: true }),
			runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY })
		]);

		expect(analyze).toEqual(again);
		expect(analyst.requests).toHaveLength(2);
	});

	it('shows the saved one when the Run again it joined fails', async () => {
		const id = watchShop();
		const saved = await runAiAnalysis(TEST_USER.id, id, {
			analyst: createFakeAnalyst(),
			today: TODAY
		});
		const failing = { model: 'fake', analyze: () => Promise.reject(new Error('overloaded')) };

		const [again, analyze] = await Promise.all([
			runAiAnalysis(TEST_USER.id, id, { analyst: failing, today: TODAY, runAgain: true }),
			runAiAnalysis(TEST_USER.id, id, { analyst: failing, today: TODAY })
		]);

		expect(again).toEqual({ status: 'failed' });
		expect(analyze).toEqual(saved);
	});

	it('refuses the 6th in a day, though today’s saved one still shows, until the next day', async () => {
		const id = watchShop();
		const analyst = createFakeAnalyst();
		const runAgain = (today: string) =>
			runAiAnalysis(TEST_USER.id, id, { analyst, today, runAgain: true });
		for (let i = 0; i < 5; i++) expect(await runAgain(TODAY)).toMatchObject({ status: 'ok' });

		expect(await runAgain(TODAY)).toEqual({ status: 'limitReached' });
		expect(analyst.requests).toHaveLength(5);
		expect(await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY })).toMatchObject({
			status: 'ok'
		});

		expect(await runAgain('2026-12-05')).toMatchObject({ status: 'ok' });
	});

	it('doesn’t count a failed run toward the limit', async () => {
		const id = watchShop();
		const analyst = createFakeAnalyst();
		const failing = { model: 'fake', analyze: () => Promise.reject(new Error('overloaded')) };
		const runAgain = (by: Analyst) =>
			runAiAnalysis(TEST_USER.id, id, { analyst: by, today: TODAY, runAgain: true });
		for (let i = 0; i < 4; i++) await runAgain(analyst);

		expect(await runAgain(failing)).toEqual({ status: 'failed' });

		expect(await runAgain(analyst)).toMatchObject({ status: 'ok' });
	});

	it('asks the new analyst once the provider is switched, and shows each its own saved one', async () => {
		const id = watchShop();
		const fake = createFakeAnalyst();
		const claude = { ...createFakeAnalyst(), model: 'claude' };
		const canned = await runAiAnalysis(TEST_USER.id, id, { analyst: fake, today: TODAY });

		const real = await runAiAnalysis(TEST_USER.id, id, { analyst: claude, today: TODAY });

		expect(claude.requests).toHaveLength(1);
		expect(real).toMatchObject({ status: 'ok' });
		expect(real).not.toEqual(canned);
		expect(await runAiAnalysis(TEST_USER.id, id, { analyst: fake, today: TODAY })).toEqual(canned);
		expect(await runAiAnalysis(TEST_USER.id, id, { analyst: claude, today: TODAY })).toEqual(real);
	});

	it('doesn’t join another analyst’s run in progress', async () => {
		const id = watchShop();
		const claude = { ...createFakeAnalyst(), model: 'claude' };

		await Promise.all([
			runAiAnalysis(TEST_USER.id, id, { analyst: createFakeAnalyst(), today: TODAY }),
			runAiAnalysis(TEST_USER.id, id, { analyst: claude, today: TODAY })
		]);

		expect(claude.requests).toHaveLength(1);
	});

	it('doesn’t count fake runs toward Claude’s limit', async () => {
		const id = watchShop();
		const runAgain = (analyst: Analyst) =>
			runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY, runAgain: true });
		const fake = createFakeAnalyst();
		const claude = { ...createFakeAnalyst(), model: 'claude' };
		for (let i = 0; i < 5; i++) await runAgain(fake);

		for (let i = 0; i < 5; i++) expect(await runAgain(claude)).toMatchObject({ status: 'ok' });

		expect(await runAgain(claude)).toEqual({ status: 'limitReached' });
	});

	it('counts a run in progress toward the limit, so two at once can’t pass it', async () => {
		const shop = watchShop();
		db()
			.insert(schema.security)
			.values({
				id: 'zea',
				ticker: 'ZEA',
				market: 'TSX',
				name: 'BMO MSCI EAFE',
				type: 'etf',
				currency: 'CAD'
			})
			.run();
		db()
			.insert(schema.watchlistEntry)
			.values({ id: 'watch-zea', userId: TEST_USER.id, securityId: 'zea', addedDate: TODAY })
			.run();
		const analyst = createFakeAnalyst();
		const options = { analyst, today: TODAY, runAgain: true };
		for (let i = 0; i < 4; i++) await runAiAnalysis(TEST_USER.id, shop, options);

		const both = await Promise.all([
			runAiAnalysis(TEST_USER.id, shop, options),
			runAiAnalysis(TEST_USER.id, 'watch-zea', options)
		]);

		expect(both).toMatchObject([{ status: 'ok' }, { status: 'limitReached' }]);
		expect(savedRows()).toHaveLength(5);
	});

	it('sends the close, target and baseline in today’s share terms, and saves the same', async () => {
		const id = watchShop();
		// 2-for-1 today, after the latest close: the $120 target, $150 baseline and $156 close are
		// now $60, $75 and $78.
		db()
			.insert(schema.securitySplit)
			.values({
				securityId: 'shop',
				exDate: '2026-12-08',
				numerator: '2',
				denominator: '1',
				source: 'provider',
				status: 'applied'
			})
			.run();
		priceQueries.upsertCloses('shop', [{ date: '2026-12-07', close: '156' }]);
		const analyst = createFakeAnalyst();

		await runAiAnalysis(TEST_USER.id, id, { analyst, today: '2026-12-08' });

		const inputs = {
			close: '78',
			closeDate: '2026-12-07',
			targetPrice: '60',
			baselineClose: '75'
		};
		expect(analyst.requests).toMatchObject([
			{
				ticker: 'SHOP',
				market: 'TSX',
				name: 'Shopify Inc',
				currency: 'CAD',
				today: '2026-12-08',
				...inputs,
				targetPriceDate: '2026-12-03',
				baselineDate: '2026-12-03',
				changeSinceAdded: '0.04', // 75 → 78
				targetDistance: '-0.2308' // 78 → 60
			}
		]);
		expect(savedRows()).toMatchObject([{ ...inputs, model: 'fake', promptVersion: 2 }]);
	});

	it('sends the price stats, split-adjusted, over the stored closes', async () => {
		const id = watchShop();
		db().delete(schema.securityClose).run();
		// 250 closes, one a day, from 2026-03-30 to 2026-12-04: 200 at $200 before a 2-for-1 on
		// 2026-10-16, then 50 at $110. Two outliers mark the range.
		const closes = Array.from({ length: 250 }, (_, i) => ({
			date: new Date(Date.UTC(2026, 2, 30 + i)).toISOString().slice(0, 10),
			close: i < 200 ? '200' : '110'
		}));
		closes[10] = { date: '2026-04-09', close: '160' };
		closes[240] = { date: '2026-11-25', close: '130' };
		priceQueries.upsertCloses('shop', [{ date: '2025-12-04', close: '176' }, ...closes]);
		db()
			.insert(schema.securitySplit)
			.values({
				securityId: 'shop',
				exDate: '2026-10-16',
				numerator: '2',
				denominator: '1',
				source: 'provider',
				status: 'applied'
			})
			.run();
		const analyst = createFakeAnalyst();

		await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });

		expect(analyst.requests[0]?.priceStats).toEqual({
			firstCloseDate: '2025-12-04',
			low52Week: { close: '80', date: '2026-04-09' },
			high52Week: { close: '130', date: '2026-11-25' },
			average50Day: '110.4', // (49 × 110 + 130) ÷ 50
			average200Day: '102.6', // (150 × 100 + 49 × 110 + 130) ÷ 200
			change3Month: { change: '0.1', since: '2026-09-04' }, // 100 → 110
			change1Year: { change: '0.25', since: '2025-12-04' } // 88 → 110
		});
	});

	it('measures the 1-year change from a history that starts within a week of a year ago', async () => {
		const id = watchShop();
		// A Backfill offers one year, and a year ago can be a weekend or holiday.
		priceQueries.upsertCloses('shop', [{ date: '2025-12-08', close: '120' }]);
		const analyst = createFakeAnalyst();

		await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });

		expect(analyst.requests[0]?.priceStats?.change1Year).toEqual({
			change: '0.25', // 120 → 150
			since: '2025-12-08'
		});
	});

	it('leaves out averages and changes the stored closes don’t reach back far enough for', async () => {
		const id = watchShop();
		const analyst = createFakeAnalyst();

		await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });

		expect(analyst.requests[0]?.priceStats).toEqual({
			firstCloseDate: '2026-12-03',
			low52Week: { close: '150', date: '2026-12-03' },
			high52Week: { close: '150', date: '2026-12-03' },
			average50Day: null,
			average200Day: null,
			change3Month: null,
			change1Year: null
		});
	});

	it('sends the note, every Holding in CAD, this Security’s own and the Cash', async () => {
		db()
			.insert(schema.security)
			.values({
				id: 'vti',
				ticker: 'VTI',
				market: 'US',
				name: 'Vanguard Total Market',
				type: 'etf',
				currency: 'USD'
			})
			.run();
		priceQueries.upsertCloses('vti', [{ date: '2026-12-03', close: '300' }]);
		priceQueries.upsertFxRates('USD', [{ date: '2026-12-03', rate: '1.4' }]);
		db()
			.insert(schema.investmentAccount)
			.values({
				id: 'tfsa',
				userId: TEST_USER.id,
				name: 'TFSA',
				type: 'tfsa',
				baseCurrency: 'CAD',
				cashStartDate: '2026-12-01',
				cashStartAmount: '2500.55'
			})
			.run();
		const buy = {
			userId: TEST_USER.id,
			accountId: 'tfsa',
			type: 'buy',
			date: '2026-01-05'
		} as const;
		db()
			.insert(schema.investmentTransaction)
			.values([
				{ ...buy, securityId: 'shop', entryOrder: 1, quantity: '4', price: '100', fxRate: '1' },
				{ ...buy, securityId: 'vti', entryOrder: 2, quantity: '10', price: '250', fxRate: '1.36' }
			])
			.run();
		const id = watchShop('Cheap after the earnings miss');
		const analyst = createFakeAnalyst();

		await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });

		expect(analyst.requests).toMatchObject([
			{
				note: 'Cheap after the earnings miss',
				holdings: [
					// 4 × 150 and 10 × 300 × 1.4, of 4800
					{ ticker: 'SHOP', market: 'TSX', valueCad: '600', portfolioShare: '0.125' },
					{ ticker: 'VTI', market: 'US', valueCad: '4200', portfolioShare: '0.875' }
				],
				ownHoldings: [{ quantity: '4', averageCost: '100', valueCad: '600' }],
				cash: { totalCad: '2500.55', accountsNotCounted: 0 }
			}
		]);
	});

	it('is "not found" for a missing entry or another user’s', async () => {
		const id = watchShop();
		const analyst = createFakeAnalyst();

		expect(await runAiAnalysis(TEST_USER.id, 'gone', { analyst, today: TODAY })).toEqual({
			status: 'notFound'
		});
		expect(await runAiAnalysis('user-b', id, { analyst, today: TODAY })).toEqual({
			status: 'notFound'
		});
		expect(analyst.requests).toEqual([]);
	});

	it('refuses while the feature is off, even with one saved today', async () => {
		const id = watchShop();
		await runAiAnalysis(TEST_USER.id, id, { analyst: createFakeAnalyst(), today: TODAY });

		expect(await runAiAnalysis(TEST_USER.id, id, { analyst: null, today: TODAY })).toEqual({
			status: 'off'
		});
	});

	it('saves nothing and logs the error when the analyst fails', async () => {
		const id = watchShop();
		const error = new Error('model overloaded');
		const analyst = { model: 'fake', analyze: () => Promise.reject(error) };

		expect(await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY })).toEqual({
			status: 'failed'
		});
		expect(savedRows()).toEqual([]);
		expect(logError).toHaveBeenCalledWith(expect.any(String), error, expect.anything());
	});

	it('goes when its watchlist entry is removed', async () => {
		const id = watchShop();
		await runAiAnalysis(TEST_USER.id, id, { analyst: createFakeAnalyst(), today: TODAY });

		expect(writeWatch(TEST_USER.id, { kind: 'delete', id }, LIMITS)).toMatchObject({ ok: true });

		expect(savedRows()).toEqual([]);
	});
});

describe('reading saved AI analyses', () => {
	const saveProvider = (aiAnalysisProvider: 'off' | 'fake') =>
		saveAppSettings({ ...NOTHING_SAVED, aiAnalysisProvider }, TEST_USER.id);

	/** Runs one that answers `stance`, even when that day already has one. */
	const analyzeAs = (entryId: string, stance: Stance, today: string, userId = TEST_USER.id) => {
		const fake = createFakeAnalyst();
		const analyst: Analyst = {
			model: 'fake',
			analyze: async (request) => ({ ...(await fake.analyze(request)), stance })
		};
		return runAiAnalysis(userId, entryId, { analyst, today, runAgain: true });
	};

	/** Watches a second Security, ZEA, for `userId` and answers the entry's id. */
	function watchZea(userId = TEST_USER.id): string {
		db()
			.insert(schema.security)
			.values({
				id: 'zea',
				ticker: 'ZEA',
				market: 'TSX',
				name: 'BMO MSCI EAFE',
				type: 'etf',
				currency: 'CAD'
			})
			.run();
		db()
			.insert(schema.watchlistEntry)
			.values({ id: 'watch-zea', userId, securityId: 'zea', addedDate: TODAY })
			.run();
		return 'watch-zea';
	}

	beforeEach(() => saveProvider('fake'));

	describe('latestStances', () => {
		it('answers the newest Stance of each entry, even of two made in the same second', async () => {
			vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-04T20:00:00Z') });
			try {
				const shop = watchShop();
				const zea = watchZea();
				await analyzeAs(shop, 'pass', TODAY);
				await analyzeAs(zea, 'needs_more_research', TODAY);
				await analyzeAs(shop, 'buy_now', TODAY);

				expect(latestStances(TEST_USER.id)).toEqual({
					[shop]: { stance: 'buy_now', day: TODAY, createdAt: expect.any(Date) },
					[zea]: { stance: 'needs_more_research', day: TODAY, createdAt: expect.any(Date) }
				});
			} finally {
				vi.useRealTimers();
			}
		});

		it('leaves out entries never analyzed and other users’', async () => {
			watchShop();
			db()
				.insert(schema.user)
				.values({ ...TEST_USER, id: 'user-b', email: 'b@example.com' })
				.run();
			await analyzeAs(watchZea('user-b'), 'pass', TODAY, 'user-b');

			expect(latestStances(TEST_USER.id)).toEqual({});
			expect(Object.keys(latestStances('user-b'))).toEqual(['watch-zea']);
		});

		it('shows none while the feature is off, and all again once back on', async () => {
			const shop = watchShop();
			await analyzeAs(shop, 'pass', TODAY);

			saveProvider('off');
			expect(latestStances(TEST_USER.id)).toEqual({});

			saveProvider('fake');
			expect(latestStances(TEST_USER.id)).toEqual({
				[shop]: { stance: 'pass', day: TODAY, createdAt: expect.any(Date) }
			});
		});

		it('logs a failed read and shows none', () => {
			db().run(sql`drop table ai_analysis`);

			expect(latestStances(TEST_USER.id)).toEqual({});
			expect(logError).toHaveBeenCalledOnce();
		});
	});

	describe('aiAnalysisHistory', () => {
		it('answers every one of the Security’s entry in full, newest first', async () => {
			vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-04T20:00:00Z') });
			try {
				const shop = watchShop();
				await analyzeAs(shop, 'pass', TODAY);
				await analyzeAs(shop, 'needs_more_research', TODAY);
				await analyzeAs(watchZea(), 'pass', TODAY);
				vi.setSystemTime(new Date('2026-12-05T20:00:00Z'));
				priceQueries.upsertCloses('shop', [{ date: '2026-12-04', close: '118' }]);
				await analyzeAs(shop, 'buy_now', '2026-12-05');

				const old = { day: TODAY, close: '150', closeDate: '2026-12-03', targetPrice: '120' };
				expect(aiAnalysisHistory(TEST_USER.id, 'shop')).toMatchObject([
					{
						stance: 'buy_now',
						confidence: 'medium',
						reasonsAgainst: ['A canned reason against buying.'],
						day: '2026-12-05',
						close: '118',
						closeDate: '2026-12-04',
						targetPrice: '120'
					},
					{ stance: 'needs_more_research', ...old },
					{ stance: 'pass', ...old }
				]);
			} finally {
				vi.useRealTimers();
			}
		});

		it('is empty for a Security not on the user’s own Watchlist', async () => {
			await analyzeAs(watchShop(), 'pass', TODAY);

			expect(aiAnalysisHistory('user-b', 'shop')).toEqual([]);
			expect(aiAnalysisHistory(TEST_USER.id, 'zea')).toEqual([]);
		});

		it('is empty while the feature is off', async () => {
			await analyzeAs(watchShop(), 'pass', TODAY);
			saveProvider('off');

			expect(aiAnalysisHistory(TEST_USER.id, 'shop')).toEqual([]);
		});

		it('logs a failed read and is empty', () => {
			watchShop();
			db().run(sql`drop table ai_analysis`);

			expect(aiAnalysisHistory(TEST_USER.id, 'shop')).toEqual([]);
			expect(logError).toHaveBeenCalledOnce();
		});
	});
});
