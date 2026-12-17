import { marketDataProviders } from '#lib/server/app-settings.js';
import { providerCallCountQueries } from '#lib/server/db/queries/index.js';

import { createAlphaVantageAdapter } from './alphavantage';
import type { ProviderConfig } from './config';
import { createEodhdAdapter } from './eodhd';
import { createFakeAdapter } from './fake';
import { createMarketData } from './seam';
import type { MarketData, MarketDataAdapter } from './types';

// The seam and the provider config it was built from, so a change of App settings rebuilds it.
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
 * The Market data seam over the providers App settings enable, in their order. Built on first use
 * and again on the first call after the providers or their limits change, which forgets which
 * provider refused our key today (at most one extra call); call counts are stored, so they carry
 * over.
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
