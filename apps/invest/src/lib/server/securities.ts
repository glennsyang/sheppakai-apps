import type { Security, SecurityValues } from '#lib/securities.js';

import { backfillNewSecurity } from './daily-update';
import { securityQueries } from './db/queries';
import { logger } from './logger';
import { getMarketData } from './market-data/index';
import type { MarketDataFailure } from './market-data/types';

// Finding a Security at the Market data provider and adding it: the only provider calls made
// outside the Daily update. Both use the providers' daily call allowance.

/**
 * Why a search failed: `text` for the user, and the `reason` the external API answers
 * (docs/API.md), so renaming one breaks its callers.
 */
const SEARCH_FAILURES: Record<
	MarketDataFailure,
	{ status: 429 | 502 | 503; text: string; reason: string }
> = {
	rateLimited: {
		status: 429,
		text: "Today's market data call limit is used up. Search works again after midnight UTC.",
		reason: 'provider_limit'
	},
	authFailed: {
		status: 502,
		text: 'The market data provider refused our API key, so search is off until it is fixed.',
		reason: 'provider_refused'
	},
	notSupported: {
		status: 502,
		text: "The market data provider doesn't offer search on this plan.",
		reason: 'provider_not_supported'
	},
	unavailable: {
		status: 503,
		text: "The market data provider isn't answering. Try again in a minute.",
		reason: 'provider_unavailable'
	}
};

/** Calls left today, or `null` if the counter can't be read. Never throws. */
export async function marketDataCallsLeft(): Promise<number | null> {
	try {
		return await getMarketData().callsLeft();
	} catch (error) {
		logger.error('Failed to read the market data call budget:', error);
		return null;
	}
}

/** Searches the Market data provider, and answers the calls left today whatever the outcome. */
export async function searchSecurities(userId: string, query: string) {
	const result = await getMarketData().search(query);
	const callsLeft = await marketDataCallsLeft();
	if (result.kind === 'ok') return { ok: true as const, results: result.value, callsLeft };

	const logFields = { userId, kind: result.kind, detail: result.detail };
	if (result.kind === 'authFailed') logger.error('Security search failed', undefined, logFields);
	else logger.warn('Security search failed', logFields);
	return { ok: false as const, ...SEARCH_FAILURES[result.kind], callsLeft };
}

/**
 * The Security for `{ticker, market}`, created from `values` if it isn't stored yet. A new one's
 * Backfill runs on after this answers.
 */
export async function addSecurity(
	values: SecurityValues
): Promise<{ security: Security; created: boolean }> {
	const added = await securityQueries.findOrCreate(values);
	if (added.created) void backfillNewSecurity(added.security);
	return added;
}
