import type { SecurityKey, SecurityValues } from '#lib/securities.js';

/** Why a Market data provider call produced no data. */
export type MarketDataFailure = 'notSupported' | 'rateLimited' | 'authFailed' | 'unavailable';

/** Every seam operation answers with one of these and never throws. */
export type MarketDataResult<T> =
	| { kind: 'ok'; value: T }
	| { kind: MarketDataFailure; detail?: string };

/** A raw as-traded close in the Security's native currency, as a decimal string. */
type Close = { date: string; close: string };

/** USD→CAD: CAD for one USD on `date`, as a decimal string. */
type FxRate = { date: string; rate: string };

/** A split from `exDate`: `numerator` new shares for every `denominator` old ones. */
export type ProviderSplit = { exDate: string; numerator: number; denominator: number };

/**
 * A search hit as an adapter reports it. Market, currency and type are loose strings: the seam
 * keeps only hits it can value (TSX / US, CAD / USD, stock / ETF).
 */
export type ProviderSearchResult = Omit<SecurityValues, 'market' | 'currency' | 'type'> & {
	market: string;
	currency: string;
	type: string;
};

/**
 * One provider's wire format (EODHD, Alpha Vantage, fake). Dates are `YYYY-MM-DD`, ranges
 * inclusive, one series per call. An adapter may throw; the seam turns that into `unavailable`.
 */
export interface MarketDataAdapter {
	search(query: string): Promise<MarketDataResult<ProviderSearchResult[]>>;
	getCloses(security: SecurityKey, from: string, to: string): Promise<MarketDataResult<Close[]>>;
	getFxRates(
		base: 'USD',
		quote: 'CAD',
		from: string,
		to: string
	): Promise<MarketDataResult<FxRate[]>>;
	getSplits(security: SecurityKey, since: string): Promise<MarketDataResult<ProviderSplit[]>>;
}

/** One provider's answer to one seam call that didn't produce data. */
export type ProviderAttempt = { provider: string; kind: MarketDataFailure; detail?: string };

/**
 * What the seam answers: the first provider's `ok` (with the `attempts` of any provider that failed
 * before it), or, when none served, a failure naming every provider tried. Its `kind` and `detail`
 * are the last `notSupported` / `unavailable` attempt's (the series itself was the trouble); when
 * every provider was rate limited or refused our key it is `rateLimited`, or `authFailed` if all
 * refused.
 */
export type MarketDataAnswer<T> =
	| { kind: 'ok'; value: T; attempts?: ProviderAttempt[] }
	| { kind: MarketDataFailure; detail?: string; attempts: ProviderAttempt[] };

/** A series the Daily update didn't update, as its run record keeps it. */
export type FailedSeries = {
	series: string;
	/** Empty for a series never reached because the run stopped calling providers. */
	attempts: ProviderAttempt[];
};

/** A Backfill (a series with nothing stored yet) only asks the operation's first provider. */
type SeriesOptions = { backfill?: boolean };

/** The Market data provider seam the rest of the app calls. */
export interface MarketData {
	search(query: string): Promise<MarketDataAnswer<SecurityValues[]>>;
	getCloses(
		security: SecurityKey,
		from: string,
		to: string,
		options?: SeriesOptions
	): Promise<MarketDataAnswer<Close[]>>;
	getFxRates(
		base: 'USD',
		quote: 'CAD',
		from: string,
		to: string,
		options?: SeriesOptions
	): Promise<MarketDataAnswer<FxRate[]>>;
	getSplits(security: SecurityKey, since: string): Promise<MarketDataAnswer<ProviderSplit[]>>;
	/** Calls left in today's (UTC) local call budgets of the providers search tries, together. */
	callsLeft(): Promise<number>;
	/** Every provider the seam can ask, in order. */
	providers: readonly string[];
	/** Calls left in today's (UTC) local call budget, per provider. */
	callsLeftByProvider(): Promise<Record<string, number>>;
}
