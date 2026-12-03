import {
	EODHD_API_KEY,
	MARKET_DATA_DAILY_CALL_LIMIT,
	MARKET_DATA_PROVIDER
} from '$app/env/private';

import { providerCallCountQueries } from '#lib/server/db/queries/index.js';

import { resolveMarketDataConfig } from './config';
import { createEodhdAdapter } from './eodhd';
import { createFakeAdapter } from './fake';
import { createMarketData } from './seam';
import type { MarketData } from './types';

let marketData: MarketData | undefined;

/** The Market data seam for the adapter `MARKET_DATA_PROVIDER` names. */
export function getMarketData(): MarketData {
	if (!marketData) {
		const config = resolveMarketDataConfig({ MARKET_DATA_PROVIDER, EODHD_API_KEY });
		marketData = createMarketData({
			adapter:
				config.provider === 'fake'
					? createFakeAdapter()
					: createEodhdAdapter({ apiKey: config.apiKey }),
			dailyLimit: MARKET_DATA_DAILY_CALL_LIMIT,
			counter: providerCallCountQueries
		});
	}
	return marketData;
}
