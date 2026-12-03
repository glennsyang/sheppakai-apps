import { CURRENCIES, MARKETS, SECURITY_TYPES, type SecurityValues } from '#lib/securities.js';

import type {
	MarketData,
	MarketDataAdapter,
	MarketDataResult,
	ProviderSearchResult
} from './types';

/** Where the seam keeps its per-UTC-day call count. */
type CallCounter = {
	used(day: string): Promise<number>;
	reserve(day: string, limit: number): Promise<boolean>;
};

type MarketDataOptions = {
	adapter: MarketDataAdapter;
	/** `MARKET_DATA_DAILY_CALL_LIMIT`. */
	dailyLimit: number;
	counter: CallCounter;
	now?: () => Date;
};

function errorDetail(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function canValue(hit: ProviderSearchResult): hit is ProviderSearchResult & SecurityValues {
	return (
		(MARKETS as readonly string[]).includes(hit.market) &&
		(CURRENCIES as readonly string[]).includes(hit.currency) &&
		(SECURITY_TYPES as readonly string[]).includes(hit.type)
	);
}

/**
 * The Market data provider seam. Wraps one adapter with the local call budget (every call,
 * search included, takes one from today's UTC count; at `dailyLimit` it answers `rateLimited`
 * without calling out) and guarantees no operation throws.
 */
export function createMarketData({
	adapter,
	dailyLimit,
	counter,
	now = () => new Date()
}: MarketDataOptions): MarketData {
	const today = () => now().toISOString().slice(0, 10);

	async function budgeted<T>(
		call: () => Promise<MarketDataResult<T>>
	): Promise<MarketDataResult<T>> {
		try {
			if (!(await counter.reserve(today(), dailyLimit))) {
				return { kind: 'rateLimited', detail: 'Daily call limit reached' };
			}
		} catch (error) {
			return { kind: 'unavailable', detail: `Call budget: ${errorDetail(error)}` };
		}
		try {
			return await call();
		} catch (error) {
			return { kind: 'unavailable', detail: errorDetail(error) };
		}
	}

	return {
		async search(query) {
			const trimmed = query.trim();
			if (!trimmed) return { kind: 'ok', value: [] };

			const result = await budgeted(() => adapter.search(trimmed));
			if (result.kind !== 'ok') return result;
			const seen = new Set<string>();
			return {
				kind: 'ok',
				value: result.value
					.filter(canValue)
					// One hit per `{ticker, market}`, the Security's identity (ADR 0002).
					.filter((hit) => {
						const key = `${hit.ticker}.${hit.market}`;
						if (seen.has(key)) return false;
						seen.add(key);
						return true;
					})
					.map(({ ticker, market, name, type, currency, isin }) => ({
						ticker,
						market,
						name,
						type,
						currency,
						isin
					}))
			};
		},
		getCloses: (security, from, to) => budgeted(() => adapter.getCloses(security, from, to)),
		getFxRates: (base, quote, from, to) =>
			budgeted(() => adapter.getFxRates(base, quote, from, to)),
		getSplits: (security, since) => budgeted(() => adapter.getSplits(security, since)),
		async callsLeft() {
			return Math.max(0, dailyLimit - (await counter.used(today())));
		}
	};
}
