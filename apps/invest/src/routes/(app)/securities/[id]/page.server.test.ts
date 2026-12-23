import { isHttpError } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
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
	todayInAppTimeZone: () => '2026-12-04'
}));

import { createFakeAnalyst } from '#lib/server/ai-analysis/fake.js';
import { runAiAnalysis } from '#lib/server/ai-analysis/index.js';
import { NOTHING_SAVED, saveAppSettings } from '#lib/server/app-settings.js';
import { priceQueries } from '#lib/server/db/queries/index.js';
import { investmentAccount, security, watchlistEntry } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { load } from './+page.server';

type Loaded = {
	security: { ticker: string };
	latestClose: { close: string } | null;
	couldBuy: {
		accounts: { id: string; name: string }[];
		chosen: { id: string; baseCurrency: 'CAD' | 'USD'; cash: string | null } | null;
		shares: string | null;
	};
	aiAnalyses: { day: string; stance: string; close: string | null }[];
};

// `load` is auto-wrapped by @sentry/sveltekit, which reads `event.request` / `event.route`.
function runLoad(id: string, search = '') {
	const event = {
		locals: { user: TEST_USER },
		params: { id },
		request: new Request(`https://invest.example.com/securities/${id}${search}`),
		url: new URL(`https://invest.example.com/securities/${id}${search}`),
		route: { id: '/(app)/securities/[id]' }
	};
	return (load as unknown as (e: typeof event) => Promise<Loaded>)(event);
}

beforeEach(() => {
	state.db = createTestDb();
	(state.db as ReturnType<typeof createTestDb>)
		.insert(security)
		.values({
			id: 'sec-shop',
			ticker: 'SHOP',
			market: 'TSX',
			name: 'Shopify Inc',
			type: 'stock',
			currency: 'CAD'
		})
		.run();
});

describe('security page load', () => {
	it('loads the security with its latest close', async () => {
		priceQueries.upsertCloses('sec-shop', [{ date: '2026-12-03', close: '120' }]);

		expect(await runLoad('sec-shop')).toMatchObject({
			security: { ticker: 'SHOP' },
			latestClose: { close: '120' }
		});
	});

	describe('what could I buy', () => {
		beforeEach(() => {
			const db = state.db as ReturnType<typeof createTestDb>;
			db.insert(security)
				.values([
					{
						id: 'sec-xeqt',
						ticker: 'XEQT',
						market: 'TSX',
						name: 'iShares Core Equity',
						type: 'etf',
						currency: 'CAD'
					},
					{ id: 'sec-vti', ticker: 'VTI', market: 'US', name: 'VTI', type: 'etf', currency: 'USD' }
				])
				.run();
			db.insert(investmentAccount)
				.values([
					{
						id: 'tfsa',
						userId: TEST_USER.id,
						name: 'TFSA',
						type: 'tfsa',
						baseCurrency: 'CAD',
						cashStartDate: '2026-12-01',
						cashStartAmount: '25'
					},
					{ id: 'rrsp', userId: TEST_USER.id, name: 'RRSP', type: 'rrsp', baseCurrency: 'CAD' }
				])
				.run();
			priceQueries.upsertCloses('sec-xeqt', [{ date: '2026-12-03', close: '45' }]);
			priceQueries.upsertCloses('sec-vti', [{ date: '2026-12-03', close: '300' }]);
		});

		it('shows what the only Account with Cash buys: $25 in TFSA buys 0.555555 XEQT', async () => {
			expect((await runLoad('sec-xeqt')).couldBuy).toEqual({
				accounts: [{ id: 'tfsa', name: 'TFSA' }],
				chosen: { id: 'tfsa', baseCurrency: 'CAD', cash: '25' },
				shares: '0.555555'
			});
		});

		it('converts CAD Cash at the latest USD/CAD for a USD Security, none while unstored', async () => {
			expect((await runLoad('sec-vti')).couldBuy.shares).toBeNull();

			priceQueries.upsertFxRates('USD', [{ date: '2026-12-03', rate: '1.25' }]);
			// $25 CAD ÷ 1.25 = $20 USD at $300.
			expect((await runLoad('sec-vti')).couldBuy.shares).toBe('0.066666');
		});

		it('shows nothing while the Security has no close', async () => {
			expect((await runLoad('sec-shop', '?buyWith=tfsa')).couldBuy).toMatchObject({
				chosen: { id: 'tfsa' },
				shares: null
			});
		});
	});

	describe('AI analysis history', () => {
		beforeEach(async () => {
			saveAppSettings({ ...NOTHING_SAVED, aiAnalysisProvider: 'fake' }, TEST_USER.id);
			priceQueries.upsertCloses('sec-shop', [{ date: '2026-12-03', close: '120' }]);
			(state.db as ReturnType<typeof createTestDb>)
				.insert(watchlistEntry)
				.values({
					id: 'watch',
					userId: TEST_USER.id,
					securityId: 'sec-shop',
					addedDate: '2026-12-03'
				})
				.run();
			await runAiAnalysis(TEST_USER.id, 'watch', {
				analyst: createFakeAnalyst(),
				today: '2026-12-03'
			});
		});

		it('lists the past AI analyses, unless the provider is off', async () => {
			expect((await runLoad('sec-shop')).aiAnalyses).toMatchObject([
				{ day: '2026-12-03', stance: 'wait_for_target', close: '120' }
			]);

			saveAppSettings({ ...NOTHING_SAVED, aiAnalysisProvider: 'off' }, TEST_USER.id);
			expect((await runLoad('sec-shop')).aiAnalyses).toEqual([]);
		});

		it('still shows the page when they can’t be read', async () => {
			(state.db as ReturnType<typeof createTestDb>).run(sql`drop table ai_analysis`);

			expect(await runLoad('sec-shop')).toMatchObject({
				security: { ticker: 'SHOP' },
				aiAnalyses: []
			});
		});
	});

	it('answers 404 for a security that does not exist', async () => {
		const failure = await runLoad('nope').catch((e: unknown) => e);

		expect(isHttpError(failure) && failure.status).toBe(404);
	});

	it('answers 500 when the data cannot be read', async () => {
		state.db = undefined;
		const failure = await runLoad('sec-shop').catch((e: unknown) => e);

		expect(isHttpError(failure) && failure.status).toBe(500);
	});
});
