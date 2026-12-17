// The Market data provider names, safe for the browser (the Admin settings form lists them).

/** Market data providers App settings and `MARKET_DATA_PROVIDERS` accept. */
export const MARKET_DATA_PROVIDER_NAMES = ['fake', 'eodhd', 'alphavantage'] as const;
export type ProviderName = (typeof MARKET_DATA_PROVIDER_NAMES)[number];

/** How the Admin settings form names each provider. */
export const PROVIDER_LABELS: Record<ProviderName, string> = {
	fake: 'Fake (canned data)',
	eodhd: 'EODHD',
	alphavantage: 'Alpha Vantage'
};
