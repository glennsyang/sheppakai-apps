import { EODHD_API_KEY, EODHD_DAILY_CALL_LIMIT, MARKET_DATA_PROVIDERS } from '$app/env/private';

import { providerCallCountQueries } from '#lib/server/db/queries/index.js';

import { resolveMarketDataConfig } from './config';
import { createEodhdAdapter } from './eodhd';
import { createFakeAdapter } from './fake';
import { createMarketData } from './seam';
import type { MarketData } from './types';

let marketData: MarketData | undefined;

/** The Market data seam over the providers `MARKET_DATA_PROVIDERS` enables, in its order. */
export function getMarketData(): MarketData {
	if (!marketData) {
		const providers = resolveMarketDataConfig({
			MARKET_DATA_PROVIDERS,
			EODHD_API_KEY,
			EODHD_DAILY_CALL_LIMIT
		});
		marketData = createMarketData({
			providers: providers.map((provider) => ({
				name: provider.name,
				dailyLimit: provider.dailyLimit,
				adapter:
					provider.name === 'fake'
						? createFakeAdapter()
						: createEodhdAdapter({ apiKey: provider.apiKey })
			})),
			counter: providerCallCountQueries
		});
	}
	return marketData;
}
