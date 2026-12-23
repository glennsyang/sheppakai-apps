import { CURRENCIES, MARKETS, SECURITY_TYPES, type SecurityValues } from '#lib/securities.js';

import type {
	MarketData,
	MarketDataAdapter,
	MarketDataAnswer,
	MarketDataResult,
	ProviderAttempt,
	ProviderSearchResult
} from './types';

type CallCounter = {
	used(provider: string, day: string): Promise<number>;
	reserve(provider: string, day: string, limit: number): Promise<boolean>;
};

type Provider = {
	name: string;
	adapter: MarketDataAdapter;
	dailyLimit: number;
};

type Operation = 'search' | 'getCloses' | 'getFxRates' | 'getSplits';

type Routes = Partial<Record<Operation, string[]>>;

type MarketDataOptions = (
	| { providers: Provider[]; routes?: Routes }
	/** Counted as `eodhd`, whose rows the call counter held before there were several. */
	| { adapter: MarketDataAdapter; dailyLimit: number }
) & {
	counter: CallCounter;
	now?: () => Date;
};

/**
 * `notSupported` moves on only where another provider may know the Security; every provider serves
 * USD/CAD alike.
 */
const MOVES_ON: Record<Operation, readonly ProviderAttempt['kind'][]> = {
	search: ['rateLimited', 'unavailable', 'authFailed', 'notSupported'],
	getCloses: ['rateLimited', 'unavailable', 'authFailed', 'notSupported'],
	getFxRates: ['rateLimited', 'unavailable', 'authFailed'],
	getSplits: []
};

const PROVIDER_TROUBLE: readonly ProviderAttempt['kind'][] = ['rateLimited', 'authFailed'];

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
 * The first `ok` wins; a failure in `MOVES_ON` asks the next provider. Splits and a Backfill only
 * ask the first. A provider answering `authFailed` isn't asked again until the next UTC day. No
 * operation throws.
 */
export function createMarketData(options: MarketDataOptions): MarketData {
	const { counter, now = () => new Date() } = options;
	const providers =
		'providers' in options
			? options.providers
			: [{ name: 'eodhd', adapter: options.adapter, dailyLimit: options.dailyLimit }];
	const routes = 'routes' in options ? (options.routes ?? {}) : {};
	const today = () => now().toISOString().slice(0, 10);

	let refused = { day: '', providers: new Set<string>() };
	function refusedToday() {
		if (refused.day !== today()) refused = { day: today(), providers: new Set() };
		return refused.providers;
	}

	function route(operation: Operation, firstOnly: boolean): Provider[] {
		const names = routes[operation];
		const ordered = names
			? names.flatMap((name) => providers.filter((provider) => provider.name === name))
			: providers;
		return firstOnly || operation === 'getSplits' ? ordered.slice(0, 1) : ordered;
	}

	async function ask<T>(
		provider: Provider,
		call: (adapter: MarketDataAdapter) => Promise<MarketDataResult<T>>
	): Promise<MarketDataResult<T>> {
		if (refusedToday().has(provider.name)) {
			return { kind: 'authFailed', detail: 'Refused our key earlier today' };
		}
		try {
			if (!(await counter.reserve(provider.name, today(), provider.dailyLimit))) {
				return { kind: 'rateLimited', detail: 'Daily call limit reached' };
			}
		} catch (error) {
			return { kind: 'unavailable', detail: `Call budget: ${errorDetail(error)}` };
		}
		let result: MarketDataResult<T>;
		try {
			result = await call(provider.adapter);
		} catch (error) {
			return { kind: 'unavailable', detail: errorDetail(error) };
		}
		if (result.kind === 'authFailed') refusedToday().add(provider.name);
		return result;
	}

	async function routed<T>(
		operation: Operation,
		call: (adapter: MarketDataAdapter) => Promise<MarketDataResult<T>>,
		{ backfill = false } = {}
	): Promise<MarketDataAnswer<T>> {
		const attempts: ProviderAttempt[] = [];
		for (const provider of route(operation, backfill)) {
			const result = await ask(provider, call);
			if (result.kind === 'ok') return attempts.length ? { ...result, attempts } : result;
			attempts.push({ provider: provider.name, kind: result.kind, detail: result.detail });
			if (!MOVES_ON[operation].includes(result.kind)) break;
		}
		return failure(attempts);
	}

	return {
		async search(query) {
			const trimmed = query.trim();
			if (!trimmed) return { kind: 'ok', value: [] };

			const result = await routed('search', (adapter) => adapter.search(trimmed));
			if (result.kind !== 'ok') return result;
			const seen = new Set<string>();
			return {
				...result,
				value: result.value
					.filter(canValue)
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
		getCloses: (security, from, to, options) =>
			routed('getCloses', (adapter) => adapter.getCloses(security, from, to), options),
		getFxRates: (base, quote, from, to, options) =>
			routed('getFxRates', (adapter) => adapter.getFxRates(base, quote, from, to), options),
		getSplits: (security, since) =>
			routed('getSplits', (adapter) => adapter.getSplits(security, since)),
		async callsLeft() {
			const left = await callsLeftOf(route('search', false));
			return Object.values(left).reduce((sum, n) => sum + n, 0);
		},
		providers: providers.map((provider) => provider.name),
		callsLeftByProvider: () => callsLeftOf(providers)
	};

	async function callsLeftOf(of: Provider[]): Promise<Record<string, number>> {
		const left: Record<string, number> = {};
		for (const provider of of) {
			left[provider.name] = Math.max(
				0,
				provider.dailyLimit - (await counter.used(provider.name, today()))
			);
		}
		return left;
	}
}

/** Prefers the last failure about the series itself over ones about the provider. */
function failure(attempts: ProviderAttempt[]): MarketDataAnswer<never> {
	const seriesTrouble = attempts.findLast((attempt) => !PROVIDER_TROUBLE.includes(attempt.kind));
	if (seriesTrouble) return { kind: seriesTrouble.kind, detail: seriesTrouble.detail, attempts };
	if (attempts.length === 0) {
		return { kind: 'unavailable', detail: 'No provider is set up for this', attempts };
	}
	const kind = attempts.every((attempt) => attempt.kind === 'authFailed')
		? 'authFailed'
		: 'rateLimited';
	return { kind, detail: attempts.findLast((attempt) => attempt.kind === kind)?.detail, attempts };
}
