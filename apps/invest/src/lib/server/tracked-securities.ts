// The Daily update fetches each tracked Security, so the cap keeps it inside the provider's daily
// call limit. Every write that can start tracking one must check here.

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
import { type Refusal, refuse } from './write-result';

export function trackedApartFromHoldings(db: SyncDb): Set<string> {
	return new Set([...alertQueries.armedSecurityIds(db), ...watchlistQueries.securityIds(db)]);
}

function trackedSecurityIds(db: SyncDb = getDb()): Set<string> {
	const held = heldSecurityIds(transactionQueries.allForDerivation(db), splitQueries.applied(db));
	return new Set([...held, ...trackedApartFromHoldings(db)]);
}

export function refuseOverTrackedCap(db: SyncDb, securityId: string, max: number): Refusal | null {
	const before = trackedSecurityIds(db);
	const cap = checkTrackedCap({ before, after: new Set([...before, securityId]), max });
	return cap.ok ? null : refuse(409, cap.reason, 'tracked_cap');
}

export function trackedSecurities(): Security[] {
	return securityQueries.listByIds([...trackedSecurityIds()]);
}
