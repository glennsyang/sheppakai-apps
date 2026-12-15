import type { SecurityKey } from '#lib/securities.js';

import type { MarketDataAdapter, ProviderSearchResult, ProviderSplit } from './types';

// The in-memory Market data provider for local dev and tests (`fake` in `MARKET_DATA_PROVIDERS`, the default).
// Everything is derived from the inputs, so the same call always gets the same answer and nothing
// touches the network.

const LISTINGS: ProviderSearchResult[] = [
	{
		ticker: 'SHOP',
		market: 'TSX',
		name: 'Shopify Inc',
		type: 'stock',
		currency: 'CAD',
		isin: 'CA82509L1076'
	},
	{
		ticker: 'SHOP',
		market: 'US',
		name: 'Shopify Inc',
		type: 'stock',
		currency: 'USD',
		isin: 'CA82509L1076'
	},
	{
		ticker: 'RY',
		market: 'TSX',
		name: 'Royal Bank of Canada',
		type: 'stock',
		currency: 'CAD',
		isin: 'CA7800871021'
	},
	{
		ticker: 'XEQT',
		market: 'TSX',
		name: 'iShares Core Equity ETF Portfolio',
		type: 'etf',
		currency: 'CAD',
		isin: 'CA46436D1087'
	},
	{
		ticker: 'VFV',
		market: 'TSX',
		name: 'Vanguard S&P 500 Index ETF',
		type: 'etf',
		currency: 'CAD',
		isin: 'CA92206C8202'
	},
	{
		ticker: 'AAPL',
		market: 'US',
		name: 'Apple Inc',
		type: 'stock',
		currency: 'USD',
		isin: 'US0378331005'
	},
	{
		ticker: 'BRK.B',
		market: 'US',
		name: 'Berkshire Hathaway Inc Class B',
		type: 'stock',
		currency: 'USD',
		isin: 'US0846707026'
	},
	{
		ticker: 'VOO',
		market: 'US',
		name: 'Vanguard S&P 500 ETF',
		type: 'etf',
		currency: 'USD',
		isin: 'US9229083632'
	},
	// Outside what the app can value: the seam filters these out of search.
	{
		ticker: 'VOD',
		market: 'LSE',
		name: 'Vodafone Group PLC',
		type: 'stock',
		currency: 'GBP',
		isin: 'GB00BH4HKS39'
	},
	{
		ticker: 'VFIAX',
		market: 'US',
		name: 'Vanguard 500 Index Fund Admiral Shares',
		type: 'fund',
		currency: 'USD',
		isin: 'US9229087104'
	}
];

const SPLITS: Record<string, ProviderSplit[]> = {
	'AAPL.US': [
		{ exDate: '2014-06-09', numerator: 7, denominator: 1 },
		{ exDate: '2020-08-31', numerator: 4, denominator: 1 }
	],
	'SHOP.TSX': [{ exDate: '2022-06-29', numerator: 10, denominator: 1 }],
	'SHOP.US': [{ exDate: '2022-06-29', numerator: 10, denominator: 1 }]
};

/** A stable 32-bit hash (FNV-1a), so prices depend only on their inputs. */
function hash(text: string): number {
	let h = 0x811c9dc5;
	for (const char of text) {
		h ^= char.codePointAt(0) ?? 0;
		h = Math.imul(h, 0x01000193);
	}
	return h >>> 0;
}

/** Every `YYYY-MM-DD` from `from` to `to`, inclusive. */
function* days(from: string, to: string): Generator<{ date: string; weekday: number }> {
	const end = Date.parse(`${to}T00:00:00Z`);
	for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += 86_400_000) {
		const day = new Date(t);
		yield { date: day.toISOString().slice(0, 10), weekday: day.getUTCDay() };
	}
}

/**
 * Like EODHD's free plan, history goes back one year before `to`, so a Backfill from a far-off
 * floor gets a year of rows.
 */
function offered(from: string, to: string): string {
	const yearBefore = new Date(Date.parse(`${to}T00:00:00Z`) - 365 * 86_400_000)
		.toISOString()
		.slice(0, 10);
	return from > yearBefore ? from : yearBefore;
}

/** `units` ten-thousandths (or millionths, with `places` 6) as a decimal string. */
function decimal(units: number, places: number): string {
	const scale = 10 ** places;
	return `${Math.floor(units / scale)}.${String(units % scale).padStart(places, '0')}`;
}

const key = ({ ticker, market }: SecurityKey) => `${ticker}.${market}`;

export function createFakeAdapter(): MarketDataAdapter {
	return {
		async search(query) {
			const needle = query.toLowerCase();
			return {
				kind: 'ok',
				value: LISTINGS.filter(
					(hit) =>
						hit.ticker.toLowerCase().includes(needle) || hit.name.toLowerCase().includes(needle)
				)
			};
		},

		async getCloses(security, from, to) {
			// A base price of $20–$320, moving up to ±5% a day around it.
			const base = 200_000 + (hash(key(security)) % 3_000_000);
			const closes = [];
			for (const { date, weekday } of days(offered(from, to), to)) {
				if (weekday === 0 || weekday === 6) continue;
				const move = (hash(`${key(security)}:${date}`) % 1001) - 500;
				closes.push({ date, close: decimal(base + Math.round((base * move) / 10_000), 4) });
			}
			return { kind: 'ok', value: closes };
		},

		async getFxRates(_base, _quote, from, to) {
			const rates = [...days(offered(from, to), to)].map(({ date }) => ({
				date,
				// 1.30–1.40 CAD per USD.
				rate: decimal(1_300_000 + (hash(`USDCAD:${date}`) % 100_000), 6)
			}));
			return { kind: 'ok', value: rates };
		},

		async getSplits(security, since) {
			return {
				kind: 'ok',
				value: (SPLITS[key(security)] ?? []).filter((split) => split.exDate >= since)
			};
		}
	};
}
