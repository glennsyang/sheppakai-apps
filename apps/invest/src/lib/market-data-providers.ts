export const MARKET_DATA_PROVIDER_NAMES = ['fake', 'eodhd', 'alphavantage'] as const;
export type ProviderName = (typeof MARKET_DATA_PROVIDER_NAMES)[number];

export const PROVIDER_LABELS: Record<ProviderName, string> = {
	fake: 'Fake (canned data)',
	eodhd: 'EODHD',
	alphavantage: 'Alpha Vantage'
};
