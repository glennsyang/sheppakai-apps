import {
	EODHD_API_KEY,
	MARKET_DATA_DAILY_CALL_LIMIT,
	MARKET_DATA_PROVIDER
} from '$app/env/private';

import { providerCallCountQueries } from '#lib/server/db/queries/index.js';

import { resolveMarketDataConfig } from './config';
import { createFakeAdapter } from './fake';
import { createMarketData } from './seam';
import type { MarketData, MarketDataAdapter } from './types';

/**
 * Placeholder until the EODHD adapter lands: every call answers `notSupported`.
 * TODO(#467): replace with the real EODHD adapter.
 */
function createPendingEodhdAdapter(): MarketDataAdapter {
	const notYet = async () =>
		({ kind: 'notSupported', detail: 'EODHD adapter not built yet' }) as const;
	return { search: notYet, getCloses: notYet, getFxRates: notYet, getSplits: notYet };
}

let marketData: MarketData | undefined;

/** The Market data seam for the adapter `MARKET_DATA_PROVIDER` names. */
export function getMarketData(): MarketData {
	if (!marketData) {
		const config = resolveMarketDataConfig({ MARKET_DATA_PROVIDER, EODHD_API_KEY });
		marketData = createMarketData({
			adapter: config.provider === 'fake' ? createFakeAdapter() : createPendingEodhdAdapter(),
			dailyLimit: MARKET_DATA_DAILY_CALL_LIMIT,
			counter: providerCallCountQueries
		});
	}
	return marketData;
}
