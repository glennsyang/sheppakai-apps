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

			expect(await call(marketData)).toEqual({
				kind,
				detail: 'from provider',
				attempts: [{ provider: 'eodhd', kind, detail: 'from provider' }]
			});
		}
	);

	it('answers unavailable instead of throwing when the adapter throws', async () => {
		const boom = () => Promise.reject(new Error('socket hang up'));
		const marketData = seam(
			stubAdapter({ search: boom, getCloses: boom, getFxRates: boom, getSplits: boom })
		);

		expect(await call(marketData)).toMatchObject({ kind: 'unavailable', detail: 'socket hang up' });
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

describe('several providers', () => {
	type Kind = 'notSupported' | 'rateLimited' | 'authFailed' | 'unavailable';
	const failing = (kind: Kind) => () => Promise.resolve({ kind, detail: `${kind} here` });
	const failingAdapter = (kind: Kind) =>
		stubAdapter({
			search: failing(kind),
			getCloses: failing(kind),
			getFxRates: failing(kind),
			getSplits: failing(kind)
		});

	/** An adapter answering `ok` with `[tag]`-shaped values, and counting its calls. */
	function serving(tag: string) {
		const calls: string[] = [];
		const adapter: MarketDataAdapter = {
			search: async () => {
				calls.push('search');
				return { kind: 'ok', value: [{ ...SHOP_TSX, name: tag }] };
			},
			getCloses: async () => {
				calls.push('getCloses');
				return { kind: 'ok', value: [{ date: '2026-12-01', close: tag }] };
			},
			getFxRates: async () => {
				calls.push('getFxRates');
				return { kind: 'ok', value: [{ date: '2026-12-01', rate: tag }] };
			},
			getSplits: async () => {
				calls.push('getSplits');
				return { kind: 'ok', value: [] };
			}
		};
		return { adapter, calls };
	}

	function routed(
		providers: { name: string; adapter: MarketDataAdapter; dailyLimit?: number }[],
		routes?: Parameters<typeof createMarketData>[0] extends infer O
			? O extends { routes?: infer R }
				? R
				: never
			: never
	) {
		return createMarketData({
			providers: providers.map(({ dailyLimit = 20, ...p }) => ({ ...p, dailyLimit })),
			routes,
			counter: providerCallCountQueries,
			now: () => now
		});
	}

	it('asks providers in order and answers with the first that serves', async () => {
		const first = serving('1');
		const second = serving('2');
		const marketData = routed([
			{ name: 'first', adapter: first.adapter },
			{ name: 'second', adapter: second.adapter }
		]);

		expect(await operations.getCloses(marketData)).toEqual({
			kind: 'ok',
			value: [{ date: '2026-12-01', close: '1' }]
		});
		expect(second.calls).toEqual([]);
	});

	it('follows each operation’s own order', async () => {
		const first = serving('1');
		const second = serving('2');
		const marketData = routed(
			[
				{ name: 'first', adapter: first.adapter },
				{ name: 'second', adapter: second.adapter }
			],
			{ getFxRates: ['second', 'first'] }
		);

		expect(await operations.getFxRates(marketData)).toMatchObject({
			value: [{ rate: '2' }]
		});
		expect(await operations.getCloses(marketData)).toMatchObject({
			value: [{ close: '1' }]
		});
	});

	describe.each([
		['search', ['rateLimited', 'unavailable', 'notSupported', 'authFailed']],
		['getCloses', ['rateLimited', 'unavailable', 'notSupported', 'authFailed']],
		['getFxRates', ['rateLimited', 'unavailable', 'authFailed']]
	] as const)('%s', (name, movesOn) => {
		it.each(movesOn)('moves on to the next provider after %s', async (kind) => {
			const marketData = routed([
				{ name: 'first', adapter: failingAdapter(kind) },
				{ name: 'second', adapter: serving('2').adapter }
			]);

			expect(await operations[name](marketData)).toMatchObject({ kind: 'ok' });
		});
	});

	it('answers FX rates notSupported without asking the next provider', async () => {
		const second = serving('2');
		const marketData = routed([
			{ name: 'first', adapter: failingAdapter('notSupported') },
			{ name: 'second', adapter: second.adapter }
		]);

		expect(await operations.getFxRates(marketData)).toEqual({
			kind: 'notSupported',
			detail: 'notSupported here',
			attempts: [{ provider: 'first', kind: 'notSupported', detail: 'notSupported here' }]
		});
		expect(second.calls).toEqual([]);
	});

	it('names every provider tried, and why each failed, when none serves', async () => {
		const marketData = routed([
			{ name: 'first', adapter: failingAdapter('rateLimited') },
			{ name: 'second', adapter: failingAdapter('unavailable') },
			{ name: 'third', adapter: failingAdapter('rateLimited') }
		]);

		expect(await operations.getCloses(marketData)).toEqual({
			kind: 'unavailable',
			detail: 'unavailable here',
			attempts: [
				{ provider: 'first', kind: 'rateLimited', detail: 'rateLimited here' },
				{ provider: 'second', kind: 'unavailable', detail: 'unavailable here' },
				{ provider: 'third', kind: 'rateLimited', detail: 'rateLimited here' }
			]
		});
	});

	it('answers rateLimited when every provider is out of calls, authFailed when all refuse', async () => {
		const limited = routed([
			{ name: 'first', adapter: failingAdapter('authFailed') },
			{ name: 'second', adapter: failingAdapter('rateLimited') }
		]);
		const refused = routed([
			{ name: 'first', adapter: failingAdapter('authFailed') },
			{ name: 'second', adapter: failingAdapter('authFailed') }
		]);

		expect(await operations.getCloses(limited)).toMatchObject({ kind: 'rateLimited' });
		expect(await operations.getCloses(refused)).toMatchObject({ kind: 'authFailed' });
	});

	it('stops asking a provider that refused our key for the rest of the day', async () => {
		const getCloses = vi.fn<MarketDataAdapter['getCloses']>(failing('authFailed'));
		const getFxRates = vi.fn<MarketDataAdapter['getFxRates']>(failing('authFailed'));
		const marketData = routed([
			{ name: 'first', adapter: stubAdapter({ getCloses, getFxRates }) },
			{ name: 'second', adapter: serving('2').adapter }
		]);

		await operations.getCloses(marketData);
		expect(await operations.getFxRates(marketData)).toEqual({
			kind: 'ok',
			value: [{ date: '2026-12-01', rate: '2' }],
			attempts: [{ provider: 'first', kind: 'authFailed', detail: 'Refused our key earlier today' }]
		});
		expect(getCloses).toHaveBeenCalledOnce();
		expect(getFxRates).not.toHaveBeenCalled();
		expect(await marketData.callsLeftByProvider()).toEqual({ first: 19, second: 18 });

		now = new Date('2026-12-04T00:00:00Z');
		await operations.getCloses(marketData);
		expect(getCloses).toHaveBeenCalledTimes(2);
	});

	it('stops asking a provider that said it was rate limited for the rest of the day', async () => {
		const getCloses = vi.fn<MarketDataAdapter['getCloses']>(failing('rateLimited'));
		const marketData = routed([
			{ name: 'first', adapter: stubAdapter({ getCloses }) },
			{ name: 'second', adapter: serving('2').adapter }
		]);

		await operations.getCloses(marketData);
		const second = await operations.getCloses(marketData);

		expect(second).toMatchObject({ kind: 'ok' });
		expect(getCloses).toHaveBeenCalledOnce();
	});

	it('keeps a call budget per provider', async () => {
		const first = serving('1');
		const second = serving('2');
		const marketData = routed([
			{ name: 'first', adapter: first.adapter, dailyLimit: 1 },
			{ name: 'second', adapter: second.adapter, dailyLimit: 5 }
		]);

		await operations.getCloses(marketData);
		const answer = await operations.getCloses(marketData);

		expect(answer).toMatchObject({ value: [{ close: '2' }] });
		expect(first.calls).toEqual(['getCloses']);
		expect(await marketData.callsLeftByProvider()).toEqual({ first: 0, second: 4 });
	});

	it('counts calls left for search across the providers search tries', async () => {
		const marketData = routed(
			[
				{ name: 'first', adapter: serving('1').adapter, dailyLimit: 3 },
				{ name: 'second', adapter: serving('2').adapter, dailyLimit: 5 },
				{ name: 'third', adapter: serving('3').adapter, dailyLimit: 7 }
			],
			{ search: ['first', 'second'] }
		);

		await operations.search(marketData);

		expect(await marketData.callsLeft()).toBe(7);
	});

	it('asks only the first provider for splits', async () => {
		const second = serving('2');
		const marketData = routed([
			{ name: 'first', adapter: failingAdapter('unavailable') },
			{ name: 'second', adapter: second.adapter }
		]);

		expect(await operations.getSplits(marketData)).toMatchObject({ kind: 'unavailable' });
		expect(second.calls).toEqual([]);
	});

	it.each([
		[
			'getCloses',
			(m: ReturnType<typeof routed>) =>
				m.getCloses(SHOP, '2000-01-01', '2026-12-03', { backfill: true })
		],
		[
			'getFxRates',
			(m: ReturnType<typeof routed>) =>
				m.getFxRates('USD', 'CAD', '2000-01-01', '2026-12-03', { backfill: true })
		]
	] as const)('asks only the first provider for a Backfill (%s)', async (_name, backfill) => {
		const second = serving('2');
		const marketData = routed([
			{ name: 'first', adapter: failingAdapter('rateLimited') },
			{ name: 'second', adapter: second.adapter }
		]);

		expect(await backfill(marketData)).toMatchObject({ kind: 'rateLimited' });
		expect(second.calls).toEqual([]);
	});
});
