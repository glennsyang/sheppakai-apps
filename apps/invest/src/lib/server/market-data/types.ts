import type { SecurityKey, SecurityValues } from '#lib/securities.js';

export type MarketDataFailure = 'notSupported' | 'rateLimited' | 'authFailed' | 'unavailable';

export type MarketDataResult<T> =
	| { kind: 'ok'; value: T }
	| { kind: MarketDataFailure; detail?: string };

type Close = { date: string; close: string };

type FxRate = { date: string; rate: string };

export type ProviderSplit = { exDate: string; numerator: number; denominator: number };

/** Market, currency and type are loose strings: the seam keeps only hits it can value. */
export type ProviderSearchResult = Omit<SecurityValues, 'market' | 'currency' | 'type'> & {
	market: string;
	currency: string;
	type: string;
};

/** An adapter may throw; the seam turns that into `unavailable`. */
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

export type ProviderAttempt = { provider: string; kind: MarketDataFailure; detail?: string };

export type MarketDataAnswer<T> =
	| { kind: 'ok'; value: T; attempts?: ProviderAttempt[] }
	| { kind: MarketDataFailure; detail?: string; attempts: ProviderAttempt[] };

export type FailedSeries = {
	series: string;
	/** Empty for a series never reached because the run stopped calling providers. */
	attempts: ProviderAttempt[];
};

type SeriesOptions = { backfill?: boolean };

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
	callsLeft(): Promise<number>;
	providers: readonly string[];
	callsLeftByProvider(): Promise<Record<string, number>>;
}
