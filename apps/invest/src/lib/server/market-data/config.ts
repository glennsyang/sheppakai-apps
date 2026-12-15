/** Market data providers `MARKET_DATA_PROVIDERS` accepts. */
export const MARKET_DATA_PROVIDER_NAMES = ['fake', 'eodhd', 'alphavantage'] as const;
type ProviderName = (typeof MARKET_DATA_PROVIDER_NAMES)[number];

/** The fake mimics the EODHD free plan's allowance, so local dev meets the same limit. */
const FAKE_DAILY_CALL_LIMIT = 20;

/**
 * One enabled Market data provider, with what it needs to run. `fake` serves canned data and
 * needs nothing, so local dev and tests never reach a real provider.
 */
type ProviderConfig =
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
 * The enabled providers, in the order every operation tries them (splits and a Backfill ask only
 * the first). Holds the cross-variable checks `src/env.ts` can't express (each SvelteKit env
 * validator sees only its own value): an enabled real provider needs its API key, and
 * `alphavantage` is never first, since its free plan serves only the last 100 trading days and no
 * TSX splits. Run once at server startup from the `init` hook, so a bad combination fails the
 * start instead of the first Daily update.
 */
export function resolveMarketDataConfig(env: MarketDataEnv): ProviderConfig[] {
	if (env.MARKET_DATA_PROVIDERS[0] === 'alphavantage') {
		throw new Error(
			'alphavantage can’t be first in MARKET_DATA_PROVIDERS: splits and Backfills ask only the ' +
				'first provider (list eodhd before it)'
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
			throw new Error(`${keyName} is required when MARKET_DATA_PROVIDERS includes ${name}`);
		}
		return { name, apiKey: key, dailyLimit: limit };
	});
}
