import { marketDataProviders } from '#lib/server/app-settings.js';
import { providerCallCountQueries } from '#lib/server/db/queries/index.js';

import { createAlphaVantageAdapter } from './alphavantage';
import type { ProviderConfig } from './config';
import { createEodhdAdapter } from './eodhd';
import { createFakeAdapter } from './fake';
import { createMarketData } from './seam';
import type { MarketData, MarketDataAdapter } from './types';

let built: { key: string; marketData: MarketData } | undefined;

function adapterFor(provider: ProviderConfig): MarketDataAdapter {
	switch (provider.name) {
		case 'fake':
			return createFakeAdapter();
		case 'eodhd':
			return createEodhdAdapter({ apiKey: provider.apiKey });
		case 'alphavantage':
			return createAlphaVantageAdapter({ apiKey: provider.apiKey });
	}
}

/**
 * Rebuilt when the App settings change. That forgets which provider refused our key today; call
 * counts are stored, so they carry over.
 */
export function getMarketData(): MarketData {
	const providers = marketDataProviders();
	const key = JSON.stringify(providers);
	if (built?.key !== key) {
		built = {
			key,
			marketData: createMarketData({
				providers: providers.map((provider) => ({
					name: provider.name,
					dailyLimit: provider.dailyLimit,
					adapter: adapterFor(provider)
				})),
				counter: providerCallCountQueries
			})
		};
	}
	return built.marketData;
}
