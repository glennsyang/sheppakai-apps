/** Market data providers `MARKET_DATA_PROVIDERS` accepts. */
export const MARKET_DATA_PROVIDER_NAMES = ['fake', 'eodhd'] as const;
type ProviderName = (typeof MARKET_DATA_PROVIDER_NAMES)[number];

/** The fake mimics the EODHD free plan's allowance, so local dev meets the same limit. */
const FAKE_DAILY_CALL_LIMIT = 20;

/**
 * One enabled Market data provider, with what it needs to run. `fake` serves canned data and
 * needs nothing, so local dev and tests never reach a real provider.
 */
type ProviderConfig =
	| { name: 'fake'; dailyLimit: number }
	| { name: 'eodhd'; apiKey: string; dailyLimit: number };

type MarketDataEnv = {
	MARKET_DATA_PROVIDERS: ProviderName[];
	EODHD_API_KEY: string | undefined;
	EODHD_DAILY_CALL_LIMIT: number;
};

/**
 * The enabled providers, in the order every operation tries them (splits and a Backfill ask only
 * the first). Holds the cross-variable check `src/env.ts` can't express (each SvelteKit env
 * validator sees only its own value): an enabled real provider needs its API key. Run once at
 * server startup from the `init` hook, so a missing key fails the start instead of the first
 * Daily update.
 */
export function resolveMarketDataConfig(env: MarketDataEnv): ProviderConfig[] {
	return env.MARKET_DATA_PROVIDERS.map((name): ProviderConfig => {
		if (name === 'fake') return { name, dailyLimit: FAKE_DAILY_CALL_LIMIT };
		if (!env.EODHD_API_KEY) {
			throw new Error('EODHD_API_KEY is required when MARKET_DATA_PROVIDERS includes eodhd');
		}
		return { name, apiKey: env.EODHD_API_KEY, dailyLimit: env.EODHD_DAILY_CALL_LIMIT };
	});
}
