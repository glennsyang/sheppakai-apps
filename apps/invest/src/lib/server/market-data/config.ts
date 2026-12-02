/** Market data providers `MARKET_DATA_PROVIDER` accepts. */
export const MARKET_DATA_PROVIDERS = ['fake', 'eodhd'] as const;

/**
 * Which Market data provider the app talks to, with what it needs to do so. `fake` serves
 * canned data and needs nothing, so local dev and tests never reach EODHD.
 */
type MarketDataConfig = { provider: 'fake' } | { provider: 'eodhd'; apiKey: string };

type MarketDataEnv = {
	MARKET_DATA_PROVIDER: (typeof MARKET_DATA_PROVIDERS)[number];
	EODHD_API_KEY: string | undefined;
};

/**
 * Cross-variable check `src/env.ts` can't express (each SvelteKit env validator sees only its
 * own value). Run once at server startup from the `init` hook, so a missing key fails the
 * start instead of the first Daily update.
 */
export function resolveMarketDataConfig(env: MarketDataEnv): MarketDataConfig {
	if (env.MARKET_DATA_PROVIDER === 'fake') return { provider: 'fake' };

	if (!env.EODHD_API_KEY) {
		throw new Error('EODHD_API_KEY is required when MARKET_DATA_PROVIDER=eodhd');
	}
	return { provider: 'eodhd', apiKey: env.EODHD_API_KEY };
}
