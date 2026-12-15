import { dec } from '#lib/decimal.js';
import type { SecurityKey } from '#lib/securities.js';

import { ourTicker, providerTicker } from './ticker-spelling';
import type {
	MarketDataAdapter,
	MarketDataFailure,
	MarketDataResult,
	ProviderSearchResult,
	ProviderSplit
} from './types';

// The Alpha Vantage Market data provider (`alphavantage` in `MARKET_DATA_PROVIDERS`), the fallback
// for closes, USD/CAD and search after EODHD. Symbols are derived from a Security's
// `{ticker, market}` (ADR 0002): TSX → `TICKER.TRT`, US → the bare ticker.
//
// The free plan's daily series are "compact": the last 100 trading days. A catch-up that would miss
// a weekday before them answers `notSupported` rather than leave a gap, so Alpha Vantage never
// suits a Backfill (which the seam only asks of the first provider anyway).
//
// Alpha Vantage answers HTTP 200 for its own errors, so the body decides: `Error Message` (an
// unknown symbol) → `notSupported`; `Information` / `Note` → `rateLimited` when it is the daily
// limit, else `unavailable` (`noticeKind`; the wording is from community reports, not yet seen
// live). It accepted an invalid key with data when tested, so it
// never answers `authFailed`.

const BASE_URL = 'https://www.alphavantage.co/query';

const TIMEOUT_MS = 15_000;

/** The free plan throttles more than one request a second; a margin on top. */
const MIN_INTERVAL_MS = 1200;

/** What `outputsize=compact` serves: a series this long may have been cut short. */
const COMPACT_ROWS = 100;

const MARKET_SUFFIX: Record<SecurityKey['market'], string> = { TSX: '.TRT', US: '' };

/** Alpha Vantage search `region` → our Market. Anything else is a listing the app can't value. */
const REGION_MARKET: Record<string, SecurityKey['market']> = {
	Toronto: 'TSX',
	'United States': 'US'
};

/** Alpha Vantage search `type` → our Security type; other types pass through for the seam to drop. */
const SEARCH_TYPE: Record<string, string> = { Equity: 'stock', ETF: 'etf' };

type SearchRow = {
	'1. symbol': string;
	'2. name': string;
	'3. type': string;
	'4. region': string;
	'8. currency': string;
};

/** One day of a daily series; only the close is read. */
type DailyRow = { '4. close': string };

type SplitRow = { effective_date: string; split_factor: string };

type AlphaVantageOptions = {
	apiKey: string;
	/** Injected for tests; defaults to the global `fetch`. */
	fetch?: typeof globalThis.fetch;
	/** Least time between two calls' starts; tests pass 0. */
	minIntervalMs?: number;
	/** Injected for tests: the clock (ms) and the pause between calls. */
	now?: () => number;
	wait?: (ms: number) => Promise<void>;
};

/** `SHOP` + `TSX` → `SHOP.TRT`; `BRK.B` + `US` → `BRK-B`. */
function symbol({ ticker, market }: SecurityKey): string {
	return `${providerTicker(ticker)}${MARKET_SUFFIX[market]}`;
}

const DAY_MS = 86_400_000;

/**
 * Whether a weekday falls strictly between `from` (a date the app already has) and `oldest` (the
 * first row of a compact series): a day the catch-up would miss. Weekends are no gap, since Alpha
 * Vantage serves none, even where EODHD stored a weekend USD/CAD row.
 */
function weekdayBetween(from: string, oldest: string): boolean {
	const end = Date.parse(`${oldest}T00:00:00Z`);
	for (let day = Date.parse(`${from}T00:00:00Z`) + DAY_MS; day < end; day += DAY_MS) {
		if (new Date(day).getUTCDay() % 6 !== 0) return true;
	}
	return false;
}

/** The per-second throttle: it passes, so the series is skipped but the run goes on. */
const BURST_NOTICE = /per second|sparingly|spreading out/i;
/** The daily allowance, spent until the next day. */
const DAILY_LIMIT_NOTICE = /rate limit|per day|daily/i;

/**
 * An `Information` / `Note` body. Only the daily limit is `rateLimited` (every provider rate
 * limited stops the Daily update); the per-second throttle and any other notice, such as a premium
 * endpoint, are `unavailable`.
 */
function noticeKind(text: string): MarketDataFailure {
	if (BURST_NOTICE.test(text)) return 'unavailable';
	return DAILY_LIMIT_NOTICE.test(text) ? 'rateLimited' : 'unavailable';
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createAlphaVantageAdapter({
	apiKey,
	fetch = globalThis.fetch,
	minIntervalMs = MIN_INTERVAL_MS,
	now = Date.now,
	wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
}: AlphaVantageOptions): MarketDataAdapter {
	/**
	 * Calls take turns, each starting at least `minIntervalMs` after the one before, so the
	 * per-second throttle never answers in place of data. The Daily update calls back to back.
	 */
	let lastStart = Number.NEGATIVE_INFINITY;
	let turns: Promise<void> = Promise.resolve();
	function nextTurn(): Promise<void> {
		const turn = turns.then(async () => {
			const delay = lastStart + minIntervalMs - now();
			if (delay > 0) await wait(delay);
			lastStart = now();
		});
		// A failed turn must not hold up the ones after it.
		turns = turn.catch(() => {});
		return turn;
	}

	/** Never let the key reach a `detail`: details are logged and can end up in Sentry. */
	const redact = (text: string) => text.replaceAll(apiKey, '***');

	/** One GET of `function`, answering the JSON object body once Alpha Vantage's own errors are read. */
	async function get(
		fn: string,
		params: Record<string, string>
	): Promise<MarketDataResult<Record<string, unknown>>> {
		const url = new URL(BASE_URL);
		url.searchParams.set('function', fn);
		for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
		// Alpha Vantage only takes the key as a query param; `redact` keeps it out of `detail`s.
		url.searchParams.set('apikey', apiKey);

		await nextTurn();
		let response: Response;
		try {
			response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			return { kind: 'unavailable', detail: redact(`Alpha Vantage request failed: ${message}`) };
		}
		if (!response.ok) {
			return {
				kind: response.status === 429 ? 'rateLimited' : 'unavailable',
				detail: `Alpha Vantage answered HTTP ${response.status}`
			};
		}

		let body: unknown;
		try {
			body = await response.json();
		} catch {
			return { kind: 'unavailable', detail: 'Alpha Vantage answered with a body that is not JSON' };
		}
		if (!isObject(body)) {
			return { kind: 'unavailable', detail: 'Alpha Vantage answered with an unexpected body' };
		}
		const message = (key: string) => redact(String(body[key]));
		if ('Error Message' in body) return { kind: 'notSupported', detail: message('Error Message') };
		for (const key of ['Information', 'Note']) {
			if (key in body) return { kind: noticeKind(String(body[key])), detail: message(key) };
		}
		return { kind: 'ok', value: body };
	}

	/**
	 * The closes of a daily series between `from` and `to` (inclusive), oldest first, from the body's
	 * `seriesKey` object (newest first, keyed by date).
	 */
	async function daily(
		fn: string,
		params: Record<string, string>,
		seriesKey: string,
		from: string,
		to: string
	): Promise<MarketDataResult<{ date: string; close: string }[]>> {
		const result = await get(fn, { ...params, outputsize: 'compact' });
		if (result.kind !== 'ok') return result;
		const series = result.value[seriesKey];
		if (!isObject(series)) {
			return { kind: 'unavailable', detail: `Alpha Vantage answered without "${seriesKey}"` };
		}
		const dates = Object.keys(series).toSorted();
		if (dates.length >= COMPACT_ROWS && weekdayBetween(from, dates[0])) {
			return {
				kind: 'notSupported',
				detail: `Alpha Vantage's compact series starts ${dates[0]}, after ${from}`
			};
		}
		const rows: { date: string; close: string }[] = [];
		for (const date of dates) {
			if (date < from || date > to) continue;
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- rows are trusted to match Alpha Vantage's documented wire shape; the recorded fixtures in alphavantage.test.ts pin it
			const close = (series[date] as DailyRow)['4. close'];
			try {
				rows.push({ date, close: dec(close).toString() });
			} catch {
				return { kind: 'unavailable', detail: `Unreadable close "${close}" on ${date}` };
			}
		}
		return { kind: 'ok', value: rows };
	}

	return {
		async search(query) {
			const result = await get('SYMBOL_SEARCH', { keywords: query });
			if (result.kind !== 'ok') return result;
			const matches = result.value.bestMatches;
			if (!Array.isArray(matches)) {
				return { kind: 'unavailable', detail: 'Alpha Vantage answered without "bestMatches"' };
			}
			const hits: ProviderSearchResult[] = [];
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- rows are trusted to match Alpha Vantage's documented wire shape; the recorded fixtures in alphavantage.test.ts pin it
			for (const row of matches as SearchRow[]) {
				const market = REGION_MARKET[row['4. region']];
				if (!market) continue;
				const suffix = MARKET_SUFFIX[market];
				const code = row['1. symbol'];
				// A TSX hit without `.TRT` is some other Toronto listing (e.g. TSX Venture's `.TRV`).
				if (suffix && !code.endsWith(suffix)) continue;
				hits.push({
					ticker: ourTicker(suffix ? code.slice(0, -suffix.length) : code),
					market,
					name: row['2. name'],
					type: SEARCH_TYPE[row['3. type']] ?? row['3. type'],
					currency: row['8. currency'],
					isin: null
				});
			}
			return { kind: 'ok', value: hits };
		},

		getCloses: (security, from, to) =>
			daily('TIME_SERIES_DAILY', { symbol: symbol(security) }, 'Time Series (Daily)', from, to),

		async getFxRates(base, quote, from, to) {
			const result = await daily(
				'FX_DAILY',
				{ from_symbol: base, to_symbol: quote },
				'Time Series FX (Daily)',
				from,
				to
			);
			if (result.kind !== 'ok') return result;
			return {
				kind: 'ok',
				value: result.value.map(({ date, close }) => ({ date, rate: close }))
			};
		},

		async getSplits(security, since) {
			const result = await get('SPLITS', { symbol: symbol(security) });
			if (result.kind !== 'ok') return result;
			const rows = result.value.data;
			if (!Array.isArray(rows)) {
				return { kind: 'unavailable', detail: 'Alpha Vantage answered without "data"' };
			}
			const splits: ProviderSplit[] = [];
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- rows are trusted to match Alpha Vantage's documented wire shape; the recorded fixtures in alphavantage.test.ts pin it
			for (const row of rows as SplitRow[]) {
				if (row.effective_date < since) continue;
				const factor = Number(row.split_factor);
				if (!Number.isFinite(factor) || factor <= 0) {
					return {
						kind: 'unavailable',
						detail: `Unreadable split factor "${row.split_factor}" on ${row.effective_date}`
					};
				}
				// A whole factor is n:1. Any other (`0.3333` for 1:3) is a lossy decimal, kept as is:
				// not a whole ratio, so it waits as a Pending split rather than change share counts.
				splits.push({ exDate: row.effective_date, numerator: factor, denominator: 1 });
			}
			splits.sort((a, b) => a.exDate.localeCompare(b.exDate));
			return { kind: 'ok', value: splits };
		}
	};
}
