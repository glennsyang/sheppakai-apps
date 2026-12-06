// The Tracked securities cap. A Security is tracked while it is held in any Account, on the
// Watchlist, or has an armed Alert; the Daily update fetches each one, so `MAX_TRACKED_SECURITIES`
// keeps it inside the provider's daily call limit. Every write that can start tracking a Security
// (a Buy, arming an Alert, adding to the Watchlist) works out the tracked set before and after its change
// and asks this module.

import type { Security } from '#lib/securities.js';

import { getDb } from './db/index';
import {
	alertQueries,
	securityQueries,
	splitQueries,
	transactionQueries,
	watchlistQueries
} from './db/queries';
import type { SyncDb } from './db/queries/transactions';
import {
	deriveStoredHoldings,
	type HoldingSplit,
	type HoldingTransaction
} from './holdings/derive';
import { refuse, type WriteResult } from './write-result';

type TrackedCapResult = { ok: true } | { ok: false; reason: string };

/**
 * Refuses a change that would track more than `max` securities and starts tracking one that
 * wasn't tracked before. A change that adds nothing new is never refused, so being over the cap
 * (after `max` is lowered) never blocks selling, editing or deleting.
 */
export function checkTrackedCap({
	before,
	after,
	max
}: {
	before: ReadonlySet<string>;
	after: ReadonlySet<string>;
	max: number;
}): TrackedCapResult {
	const addsOne = [...after].some((id) => !before.has(id));
	if (!addsOne || after.size <= max) return { ok: true };
	return {
		ok: false,
		reason:
			`You already track ${max} securities, the most the Daily update can fetch each day. ` +
			'Sell out of one (or take it off the watchlist and its alerts) before adding another.'
	};
}

/** Securities held (above zero) in any Account. Stored Transactions never go below zero. */
export function heldSecurityIds(
	transactions: HoldingTransaction[],
	splits: HoldingSplit[]
): Set<string> {
	const result = deriveStoredHoldings(transactions, splits);
	return new Set(result.holdings.filter((h) => h.quantity.gt(0)).map((h) => h.securityId));
}

/** Securities tracked whatever Holdings do: with an armed Alert or on the Watchlist. */
export function trackedApartFromHoldings(db: SyncDb): Set<string> {
	return new Set([...alertQueries.armedSecurityIds(db), ...watchlistQueries.securityIds(db)]);
}

/** Ids of the Tracked securities: held in any Account, with an armed Alert or on the Watchlist. */
function trackedSecurityIds(db: SyncDb = getDb()): Set<string> {
	const held = heldSecurityIds(transactionQueries.allForDerivation(db), splitQueries.applied(db));
	return new Set([...held, ...trackedApartFromHoldings(db)]);
}

/**
 * The refusal for a write that would start tracking `securityId` (arming an Alert, adding to the
 * Watchlist) when that makes one Security too many; `null` when it may go ahead.
 */
export function refuseOverTrackedCap(
	db: SyncDb,
	securityId: string,
	max: number
): Exclude<WriteResult, { ok: true }> | null {
	const before = trackedSecurityIds(db);
	const cap = checkTrackedCap({ before, after: new Set([...before, securityId]), max });
	return cap.ok ? null : refuse(409, cap.reason);
}

/** The Tracked securities, by ticker. */
export function trackedSecurities(): Security[] {
	return securityQueries.listByIds([...trackedSecurityIds()]);
}
