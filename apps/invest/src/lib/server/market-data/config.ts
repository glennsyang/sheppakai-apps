import type { ProviderName } from '#lib/market-data-providers.js';

export { MARKET_DATA_PROVIDER_NAMES, type ProviderName } from '#lib/market-data-providers.js';

/** Mimics EODHD's free plan, so local dev meets the same limit. */
const FAKE_DAILY_CALL_LIMIT = 20;

export type ProviderConfig =
	| { name: 'fake'; dailyLimit: number }
	| { name: 'eodhd' | 'alphavantage'; apiKey: string; dailyLimit: number };

type MarketDataEnv = {
	MARKET_DATA_PROVIDERS: ProviderName[];
	EODHD_API_KEY: string | undefined;
	EODHD_DAILY_CALL_LIMIT: number;
	ALPHA_VANTAGE_API_KEY: string | undefined;
	ALPHA_VANTAGE_DAILY_CALL_LIMIT: number;
};

/**
 * The one place for the provider rules. `alphavantage` is never first: its free plan serves only
 * the last 100 trading days and no TSX splits.
 */
export function resolveMarketDataConfig(env: MarketDataEnv): ProviderConfig[] {
	if (env.MARKET_DATA_PROVIDERS.length === 0) {
		throw new Error('Enable at least one market data provider');
	}
	if (env.MARKET_DATA_PROVIDERS[0] === 'alphavantage') {
		throw new Error(
			'alphavantage can’t be the first market data provider: splits and Backfills ask only the ' +
				'first provider (put eodhd before it)'
		);
	}
	const real = {
		eodhd: { key: env.EODHD_API_KEY, keyName: 'EODHD_API_KEY', limit: env.EODHD_DAILY_CALL_LIMIT },
		alphavantage: {
			key: env.ALPHA_VANTAGE_API_KEY,
			keyName: 'ALPHA_VANTAGE_API_KEY',
			limit: env.ALPHA_VANTAGE_DAILY_CALL_LIMIT
		}
	};
	return env.MARKET_DATA_PROVIDERS.map((name): ProviderConfig => {
		if (name === 'fake') return { name, dailyLimit: FAKE_DAILY_CALL_LIMIT };
		const { key, keyName, limit } = real[name];
		if (!key) {
			throw new Error(`${name} needs ${keyName}, which isn’t set`);
		}
		return { name, apiKey: key, dailyLimit: limit };
	});
}
