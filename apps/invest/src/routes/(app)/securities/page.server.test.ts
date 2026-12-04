import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MarketData } from '#lib/server/market-data/types.js';

const state = vi.hoisted(() => ({
	db: undefined as unknown,
	marketData: undefined as unknown as MarketData
}));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/market-data/index.js', () => ({ getMarketData: () => state.marketData }));
vi.mock('#lib/server/market-data/backfill.js', () => ({
	backfillNewSecurity: vi.fn<() => Promise<void>>(() => Promise.resolve())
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
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { backfillNewSecurity } from '#lib/server/market-data/backfill.js';
import { createFakeAdapter } from '#lib/server/market-data/fake.js';
import { createMarketData } from '#lib/server/market-data/seam.js';
import type { MarketDataAdapter } from '#lib/server/market-data/types.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { actions, load } from './+page.server';

type LoadResult = {
	securities: { id: string; ticker: string; market: string; name: string }[];
	callsLeft: number | null;
	loadError?: string;
};

function useMarketData(adapter: MarketDataAdapter = createFakeAdapter(), dailyLimit = 5) {
	state.marketData = createMarketData({ adapter, dailyLimit, counter: providerCallCountQueries });
}

// `load` is auto-wrapped by @sentry/sveltekit, which reads `event.request` / `event.route`.
function runLoad() {
	const event = {
		locals: { user: TEST_USER },
		request: new Request('https://invest.example.com/securities'),
		url: new URL('https://invest.example.com/securities'),
		route: { id: '/(app)/securities' }
	};
	return (load as unknown as (e: typeof event) => Promise<LoadResult>)(event);
}

type SearchOutcome = {
	status?: number;
	data?: { form: { message?: App.Superforms.Message }; callsLeft?: number };
	form?: { message?: App.Superforms.Message };
	results?: { ticker: string; market: string; currency: string }[];
	callsLeft?: number;
};

async function search(query: string) {
	const action = actions.searchSecurities as (event: never) => unknown;
	return (await action(
		actionEvent('/securities', 'searchSecurities', { query }, { user: TEST_USER }) as never
	)) as SearchOutcome;
}

const SHOP_TSX = {
	ticker: 'SHOP',
	market: 'TSX',
	name: 'Shopify Inc',
	type: 'stock',
	currency: 'CAD',
	isin: 'CA82509L1076'
};

function pick(fields: Record<string, string> = SHOP_TSX) {
	return runAction(
		actions.pickSecurity,
		actionEvent('/securities', 'pickSecurity', fields, { user: TEST_USER })
	);
}

beforeEach(() => {
	state.db = createTestDb();
	useMarketData();
	vi.mocked(backfillNewSecurity).mockClear();
});

describe('searchSecurities', () => {
	it('answers TSX and US listings in CAD or USD, and the calls left today', async () => {
		const result = await search('shop');

		expect(result.results).toEqual([
			expect.objectContaining({ ticker: 'SHOP', market: 'TSX', currency: 'CAD' }),
			expect.objectContaining({ ticker: 'SHOP', market: 'US', currency: 'USD' })
		]);
		expect(result.callsLeft).toBe(4);
		expect((await runLoad()).callsLeft).toBe(4);
	});

	it('drops listings the app cannot value', async () => {
		expect((await search('vodafone')).results).toEqual([]);
	});

	it('refuses a blank search with a 400, without calling the provider', async () => {
		const result = await search('  ');

		expect(result.status).toBe(400);
		expect((await runLoad()).callsLeft).toBe(5);
	});

	it('says so, with no calls left, once the daily limit is reached', async () => {
		useMarketData(createFakeAdapter(), 1);
		await search('shop');

		const result = await search('apple');

		expect(result).toMatchObject({
			status: 429,
			data: { form: { message: { type: 'error' } }, callsLeft: 0 }
		});
		expect(result.data?.form.message?.text).toMatch(/limit/i);
	});

	it.each([
		['authFailed', 502],
		['notSupported', 502],
		['unavailable', 503]
	] as const)('shows an error when the provider answers %s', async (kind, status) => {
		useMarketData({ ...createFakeAdapter(), search: async () => ({ kind }) });

		const result = await search('shop');

		expect(result).toMatchObject({
			status,
			data: { form: { message: { type: 'error' } }, callsLeft: 4 }
		});
	});
});

describe('pickSecurity', () => {
	it('creates the Security, lists it, and starts its backfill', async () => {
		const result = await pick();

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect((await runLoad()).securities).toMatchObject([
			{ ticker: 'SHOP', market: 'TSX', name: 'Shopify Inc' }
		]);
		expect(backfillNewSecurity).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ ticker: 'SHOP', market: 'TSX' })
		);
	});

	it('yields one Security when the same ticker and market are picked twice', async () => {
		await pick();
		const again = await pick({ ...SHOP_TSX, name: 'Shopify Inc.' });

		expect(again).toMatchObject({ form: { message: { type: 'success' } } });
		expect((await runLoad()).securities).toHaveLength(1);
		expect(backfillNewSecurity).toHaveBeenCalledOnce();
	});

	it('treats a ticker in any case as the same Security', async () => {
		await pick();
		await pick({ ...SHOP_TSX, ticker: ' shop ' });

		expect((await runLoad()).securities).toMatchObject([{ ticker: 'SHOP', market: 'TSX' }]);
	});

	it('answers without waiting for the backfill to finish', async () => {
		vi.mocked(backfillNewSecurity).mockImplementationOnce(() => new Promise(() => {}));

		expect(await pick()).toMatchObject({ form: { message: { type: 'success' } } });
		expect((await runLoad()).securities).toHaveLength(1);
	});

	it('keeps the same ticker on two markets as two Securities', async () => {
		await pick();
		await pick({ ...SHOP_TSX, market: 'US', currency: 'USD' });

		expect((await runLoad()).securities.map((s) => `${s.ticker}.${s.market}`)).toEqual([
			'SHOP.TSX',
			'SHOP.US'
		]);
	});

	it.each([
		['market', { ...SHOP_TSX, market: 'LSE' }],
		['currency', { ...SHOP_TSX, currency: 'GBP' }],
		['type', { ...SHOP_TSX, type: 'fund' }],
		['ticker', { ...SHOP_TSX, ticker: ' ' }]
	])('refuses a bad %s with a 400 and creates nothing', async (_field, fields) => {
		const result = await pick(fields);

		expect(result.status).toBe(400);
		expect((await runLoad()).securities).toEqual([]);
	});
});

describe('load', () => {
	it('shows a load error instead of failing the page when the database is unavailable', async () => {
		state.db = undefined;

		expect(await runLoad()).toMatchObject({ securities: [], loadError: expect.any(String) });
	});
});
