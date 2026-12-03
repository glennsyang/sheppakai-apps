import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import { providerCallCountQueries } from '#lib/server/db/queries/index.js';
import { createTestDb } from '#lib/server/db/test-db.js';

import { createMarketData } from './seam';
import type { MarketDataAdapter, MarketDataResult, ProviderSearchResult } from './types';

const SHOP_TSX: ProviderSearchResult = {
	ticker: 'SHOP',
	market: 'TSX',
	name: 'Shopify Inc',
	type: 'stock',
	currency: 'CAD',
	isin: 'CA82509L1076'
};

function ok<T>(value: T): Promise<MarketDataResult<T>> {
	return Promise.resolve({ kind: 'ok', value });
}

/** An adapter where every operation answers `ok` with nothing, unless overridden. */
function stubAdapter(overrides: Partial<MarketDataAdapter> = {}): MarketDataAdapter {
	return {
		search: () => ok([]),
		getCloses: () => ok([]),
		getFxRates: () => ok([]),
		getSplits: () => ok([]),
		...overrides
	};
}

let now = new Date('2026-12-03T12:00:00Z');

function seam(adapter: MarketDataAdapter, dailyLimit = 20) {
	return createMarketData({
		adapter,
		dailyLimit,
		counter: providerCallCountQueries,
		now: () => now
	});
}

const SHOP = { ticker: 'SHOP', market: 'TSX' } as const;

/** One call of each operation, so every test can run against all four. */
const operations = {
	search: (m: ReturnType<typeof seam>) => m.search('shop'),
	getCloses: (m: ReturnType<typeof seam>) => m.getCloses(SHOP, '2026-11-01', '2026-12-01'),
	getFxRates: (m: ReturnType<typeof seam>) =>
		m.getFxRates('USD', 'CAD', '2026-11-01', '2026-12-01'),
	getSplits: (m: ReturnType<typeof seam>) => m.getSplits(SHOP, '2025-01-01')
} as const;

beforeEach(() => {
	state.db = createTestDb();
	now = new Date('2026-12-03T12:00:00Z');
});

describe('search', () => {
	it('keeps only TSX / US listings priced in CAD / USD, as stocks or ETFs', async () => {
		const hits: ProviderSearchResult[] = [
			SHOP_TSX,
			{ ...SHOP_TSX, market: 'US', currency: 'USD', isin: null },
			{ ...SHOP_TSX, market: 'LSE', currency: 'GBP' },
			{ ...SHOP_TSX, market: 'NEO', currency: 'CAD' },
			{ ...SHOP_TSX, market: 'US', currency: 'EUR' },
			{ ...SHOP_TSX, type: 'fund' }
		];
		const marketData = seam(stubAdapter({ search: () => ok(hits) }));

		expect(await marketData.search('shop')).toEqual({
			kind: 'ok',
			value: [SHOP_TSX, { ...SHOP_TSX, market: 'US', currency: 'USD', isin: null }]
		});
	});

	it('answers each ticker and market once', async () => {
		const marketData = seam(stubAdapter({ search: () => ok([SHOP_TSX, SHOP_TSX]) }));

		expect(await marketData.search('shop')).toEqual({ kind: 'ok', value: [SHOP_TSX] });
	});

	it('does not call the provider for a blank query, nor count it', async () => {
		const search = vi.fn<MarketDataAdapter['search']>(() => ok([SHOP_TSX]));
		const marketData = seam(stubAdapter({ search }));

		expect(await marketData.search('   ')).toEqual({ kind: 'ok', value: [] });
		expect(search).not.toHaveBeenCalled();
		expect(await marketData.callsLeft()).toBe(20);
	});
});

describe.each(Object.entries(operations))('%s', (_name, call) => {
	it.each(['notSupported', 'rateLimited', 'authFailed', 'unavailable'] as const)(
		'passes on a %s answer from the provider',
		async (kind) => {
			const fail = () => Promise.resolve({ kind, detail: 'from provider' });
			const marketData = seam(
				stubAdapter({ search: fail, getCloses: fail, getFxRates: fail, getSplits: fail })
			);

			expect(await call(marketData)).toEqual({ kind, detail: 'from provider' });
		}
	);

	it('answers unavailable instead of throwing when the adapter throws', async () => {
		const boom = () => Promise.reject(new Error('socket hang up'));
		const marketData = seam(
			stubAdapter({ search: boom, getCloses: boom, getFxRates: boom, getSplits: boom })
		);

		expect(await call(marketData)).toEqual({ kind: 'unavailable', detail: 'socket hang up' });
	});

	it('answers unavailable instead of throwing when the call counter fails', async () => {
		state.db = undefined;

		expect(await call(seam(stubAdapter()))).toMatchObject({ kind: 'unavailable' });
	});

	it('counts the call against today’s budget', async () => {
		const marketData = seam(stubAdapter(), 5);

		await call(marketData);

		expect(await marketData.callsLeft()).toBe(4);
	});
});

describe('local call budget', () => {
	it('answers rateLimited at the limit without calling the provider', async () => {
		const getCloses = vi.fn<MarketDataAdapter['getCloses']>(() => ok([]));
		const marketData = seam(stubAdapter({ getCloses }), 2);

		await operations.search(marketData);
		await operations.getCloses(marketData);
		const third = await operations.getCloses(marketData);

		expect(third).toMatchObject({ kind: 'rateLimited' });
		expect(getCloses).toHaveBeenCalledTimes(1);
		expect(await marketData.callsLeft()).toBe(0);
	});

	it('counts calls the provider failed', async () => {
		const marketData = seam(stubAdapter({ getSplits: () => Promise.reject(new Error('down')) }), 3);

		await operations.getSplits(marketData);

		expect(await marketData.callsLeft()).toBe(2);
	});

	it('starts afresh at midnight UTC', async () => {
		const marketData = seam(stubAdapter(), 1);
		now = new Date('2026-12-03T23:59:59Z');
		await operations.getFxRates(marketData);
		expect(await operations.getFxRates(marketData)).toMatchObject({ kind: 'rateLimited' });

		now = new Date('2026-12-04T00:00:00Z');

		expect(await marketData.callsLeft()).toBe(1);
		expect(await operations.getFxRates(marketData)).toEqual({ kind: 'ok', value: [] });
	});

	it('shares one budget between seams over the same counter', async () => {
		await operations.search(seam(stubAdapter(), 3));
		await operations.search(seam(stubAdapter(), 3));

		expect(await seam(stubAdapter(), 3).callsLeft()).toBe(1);
	});
});
