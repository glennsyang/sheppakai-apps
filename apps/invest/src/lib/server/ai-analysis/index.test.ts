import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
const logError = vi.hoisted(() => vi.fn<(...args: unknown[]) => void>());
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/logger.js', () => ({ logger: { error: logError } }));

import { priceQueries } from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { writeWatch } from '#lib/server/watchlist.js';

import { createFakeAnalyst } from './fake';
import { runAiAnalysis } from './index';

const TODAY = '2026-12-04';
const LIMITS = { maxTracked: 6, today: TODAY };

function db() {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set in beforeEach
	return state.db as ReturnType<typeof createTestDb>;
}

const savedRows = () => db().select().from(schema.aiAnalysis).all();

/** Watches SHOP with a $120 target and answers the entry's id. */
function watchShop(): string {
	const result = writeWatch(
		TEST_USER.id,
		{
			kind: 'create',
			values: { securityId: 'shop', targetPrice: '120', note: '', alsoAlert: false }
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

	it('asks the analyst again the next day', async () => {
		const id = watchShop();
		const analyst = createFakeAnalyst();

		await runAiAnalysis(TEST_USER.id, id, { analyst, today: TODAY });
		const next = await runAiAnalysis(TEST_USER.id, id, { analyst, today: '2026-12-05' });

		expect(next).toMatchObject({ status: 'ok', analysis: { day: '2026-12-05' } });
		expect(analyst.requests).toHaveLength(2);
	});

	it('sends the close, target and baseline in today’s share terms, and saves the same', async () => {
		const id = watchShop();
		// 2-for-1 after the watch: the $120 target and $150 baseline are now $60 and $75.
		db()
			.insert(schema.securitySplit)
			.values({
				securityId: 'shop',
				exDate: '2026-12-07',
				numerator: '2',
				denominator: '1',
				source: 'provider',
				status: 'applied'
			})
			.run();
		priceQueries.upsertCloses('shop', [{ date: '2026-12-07', close: '78' }]);
		const analyst = createFakeAnalyst();

		await runAiAnalysis(TEST_USER.id, id, { analyst, today: '2026-12-08' });

		const inputs = {
			close: '78',
			closeDate: '2026-12-07',
			targetPrice: '60',
			baselineClose: '75',
			promptVersion: 1
		};
		expect(analyst.requests).toEqual([
			{ ticker: 'SHOP', market: 'TSX', name: 'Shopify Inc', currency: 'CAD', ...inputs }
		]);
		expect(savedRows()).toMatchObject([{ ...inputs, model: 'fake' }]);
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
