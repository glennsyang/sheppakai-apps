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
 * One provider's wire format (EODHD, fake). Dates are `YYYY-MM-DD`, ranges inclusive, one series
 * per call. An adapter may throw; the seam turns that into `unavailable`.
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

/** The Market data provider seam the rest of the app calls. */
export interface MarketData {
	search(query: string): Promise<MarketDataResult<SecurityValues[]>>;
	getCloses: MarketDataAdapter['getCloses'];
	getFxRates: MarketDataAdapter['getFxRates'];
	getSplits: MarketDataAdapter['getSplits'];
	/** Calls left in today's (UTC) local call budget. */
	callsLeft(): Promise<number>;
}
