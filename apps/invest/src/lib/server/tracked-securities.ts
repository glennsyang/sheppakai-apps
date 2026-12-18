// The Tracked securities cap. A Security is tracked while it is held in any Account, on the
// Watchlist, or has an armed Alert; the Daily update fetches each one, so the cap (an App setting)
// keeps it inside the provider's daily call limit. Every write that can start tracking a Security
// (a Buy, arming an Alert, adding to the Watchlist) works out the tracked set before and after its
// change here and asks the pure rule in `tracked-cap.ts`.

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
import { checkTrackedCap, heldSecurityIds } from './tracked-cap';
import { refuse, type WriteResult } from './write-result';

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
