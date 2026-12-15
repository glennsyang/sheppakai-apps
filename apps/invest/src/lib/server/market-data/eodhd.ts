import { CURRENCIES, type SecurityKey } from '#lib/securities.js';

import type {
	MarketDataAdapter,
	MarketDataFailure,
	MarketDataResult,
	ProviderSearchResult,
	ProviderSplit
} from './types';

// The EODHD Market data provider (`eodhd` in `MARKET_DATA_PROVIDERS`). Symbols are derived from a
// Security's `{ticker, market}` (ADR 0002); there is no mapping table.

const BASE_URL = 'https://eodhd.com/api';

const TIMEOUT_MS = 15_000;
const SEARCH_LIMIT = 50;

/** HTTP statuses with their own meaning; any other failure is `unavailable`. */
const STATUS_KIND: Record<number, MarketDataFailure> = {
	401: 'authFailed',
	402: 'rateLimited',
	429: 'rateLimited',
	403: 'notSupported',
	// "Ticker Not Found.": an unknown symbol, so retrying won't help.
	404: 'notSupported'
};

const MARKET_SUFFIX = { TSX: 'TO', US: 'US' } as const;

/** EODHD search `Exchange` → our Market. Anything else is a listing the app can't value. */
const EXCHANGE_MARKET: Record<string, SecurityKey['market']> = { TO: 'TSX', US: 'US' };

/** EODHD search `Type` → our Security type; other types pass through for the seam to drop. */
const SEARCH_TYPE: Record<string, string> = { 'Common Stock': 'stock', ETF: 'etf' };

type SearchRow = {
	Code: string;
	Exchange: string;
	Name: string;
	Type: string;
	Currency: string;
	ISIN: string | null;
};

type EodRow = { date: string; close: number };
type SplitRow = { date: string; split: string };

/** `"2.000000/1.000000"` → `{ numerator: 2, denominator: 1 }`. */
const SPLIT_RATIO = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/;

type EodhdOptions = {
	apiKey: string;
	/** Injected for tests; defaults to the global `fetch`. */
	fetch?: typeof globalThis.fetch;
};

/** `SHOP` + `TSX` → `SHOP.TO`; `BRK.B` + `US` → `BRK-B.US`. */
function symbol({ ticker, market }: SecurityKey): string {
	return `${ticker.replaceAll('.', '-')}.${MARKET_SUFFIX[market]}`;
}

/** A search hit's `Code` back to our ticker, the inverse of `symbol`: `BRK-B` → `BRK.B`. */
function tickerFromCode(code: string): string {
	return code.replaceAll('-', '.');
}

export function createEodhdAdapter({
	apiKey,
	fetch = globalThis.fetch
}: EodhdOptions): MarketDataAdapter {
	/** Never let the key reach a `detail`: details are logged and can end up in Sentry. */
	const redact = (text: string) => text.replaceAll(apiKey, '***');

	/** One GET. Every EODHD endpoint the app uses answers with a JSON array. */
	async function get<T>(
		path: string,
		params: Record<string, string> = {}
	): Promise<MarketDataResult<T[]>> {
		const url = new URL(`${BASE_URL}/${path}`);
		for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
		url.searchParams.set('fmt', 'json');
		// EODHD only takes the key as a query param. Sentry's built-in denylist (`token`) filters it
		// out of the outgoing-request URLs it records; `redact` keeps it out of `detail`s.
		url.searchParams.set('api_token', apiKey);

		let response: Response;
		try {
			response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			return { kind: 'unavailable', detail: redact(`EODHD request failed: ${message}`) };
		}

		if (!response.ok) {
			const kind = STATUS_KIND[response.status] ?? 'unavailable';
			return { kind, detail: `EODHD answered HTTP ${response.status}` };
		}

		let body: unknown;
		try {
			body = await response.json();
		} catch {
			return { kind: 'unavailable', detail: 'EODHD answered with a body that is not JSON' };
		}
		if (!Array.isArray(body)) {
			return { kind: 'unavailable', detail: 'EODHD answered with an unexpected body' };
		}
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- rows are trusted to match EODHD's documented wire shape; the recorded fixtures in eodhd.test.ts pin it
		return { kind: 'ok', value: body as T[] };
	}

	return {
		async search(query) {
			const result = await get<SearchRow>(`search/${encodeURIComponent(query)}`, {
				// Room for TSX / US hits after other exchanges are dropped (EODHD's default is 15).
				limit: String(SEARCH_LIMIT)
			});
			if (result.kind !== 'ok') return result;
			const hits: ProviderSearchResult[] = [];
			for (const row of result.value) {
				const market = EXCHANGE_MARKET[row.Exchange];
				if (!market || !(CURRENCIES as readonly string[]).includes(row.Currency)) continue;
				hits.push({
					ticker: tickerFromCode(row.Code),
					market,
					name: row.Name,
					type: SEARCH_TYPE[row.Type] ?? row.Type,
					currency: row.Currency,
					isin: row.ISIN || null
				});
			}
			return { kind: 'ok', value: hits };
		},

		async getCloses(security, from, to) {
			const result = await get<EodRow>(`eod/${encodeURIComponent(symbol(security))}`, {
				from,
				to
			});
			if (result.kind !== 'ok') return result;
			return {
				kind: 'ok',
				value: result.value.map((row) => ({ date: row.date, close: String(row.close) }))
			};
		},

		async getFxRates(base, quote, from, to) {
			const result = await get<EodRow>(`eod/${base}${quote}.FOREX`, { from, to });
			if (result.kind !== 'ok') return result;
			return {
				kind: 'ok',
				value: result.value.map((row) => ({ date: row.date, rate: String(row.close) }))
			};
		},

		async getSplits(security, since) {
			const result = await get<SplitRow>(`splits/${encodeURIComponent(symbol(security))}`, {
				from: since
			});
			if (result.kind !== 'ok') return result;
			const splits: ProviderSplit[] = [];
			for (const row of result.value) {
				const ratio = SPLIT_RATIO.exec(row.split);
				if (!ratio) {
					return { kind: 'unavailable', detail: `Unreadable split "${row.split}" on ${row.date}` };
				}
				splits.push({
					exDate: row.date,
					numerator: Number(ratio[1]),
					denominator: Number(ratio[2])
				});
			}
			return { kind: 'ok', value: splits };
		}
	};
}
