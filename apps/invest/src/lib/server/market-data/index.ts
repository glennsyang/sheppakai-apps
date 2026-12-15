import {
	ALPHA_VANTAGE_API_KEY,
	ALPHA_VANTAGE_DAILY_CALL_LIMIT,
	EODHD_API_KEY,
	EODHD_DAILY_CALL_LIMIT,
	MARKET_DATA_PROVIDERS
} from '$app/env/private';

import { providerCallCountQueries } from '#lib/server/db/queries/index.js';

import { createAlphaVantageAdapter } from './alphavantage';
import { resolveMarketDataConfig } from './config';
import { createEodhdAdapter } from './eodhd';
import { createFakeAdapter } from './fake';
import { createMarketData } from './seam';
import type { MarketData, MarketDataAdapter } from './types';

let marketData: MarketData | undefined;

function adapterFor(
	provider: ReturnType<typeof resolveMarketDataConfig>[number]
): MarketDataAdapter {
	switch (provider.name) {
		case 'fake':
			return createFakeAdapter();
		case 'eodhd':
			return createEodhdAdapter({ apiKey: provider.apiKey });
		case 'alphavantage':
			return createAlphaVantageAdapter({ apiKey: provider.apiKey });
	}
}

/** The Market data seam over the providers `MARKET_DATA_PROVIDERS` enables, in its order. */
export function getMarketData(): MarketData {
	if (!marketData) {
		const providers = resolveMarketDataConfig({
			MARKET_DATA_PROVIDERS,
			EODHD_API_KEY,
			EODHD_DAILY_CALL_LIMIT,
			ALPHA_VANTAGE_API_KEY,
			ALPHA_VANTAGE_DAILY_CALL_LIMIT
		});
		marketData = createMarketData({
			providers: providers.map((provider) => ({
				name: provider.name,
				dailyLimit: provider.dailyLimit,
				adapter: adapterFor(provider)
			})),
			counter: providerCallCountQueries
		});
	}
	return marketData;
}
