import { dec, parseDecimal, QUANTITY_DP } from '#lib/decimal.js';
import type { Security } from '#lib/securities.js';
import { isWholeRatio } from '#lib/splits.js';
import { formatLocalTimestamp } from '#lib/utils/dates.js';

import type { WriteResult } from './actions/guarded-write';
import { getDb } from './db/index';
import { securityQueries, splitQueries, transactionQueries } from './db/queries';
import type { SplitValues } from './db/queries/splits';
import type { SyncDb } from './db/queries/transactions';
import { deriveHoldings, type HoldingSplit } from './holdings/derive';
import type { ProviderSplit } from './market-data/types';
import { belowZeroText } from './transactions';

// Storing and changing Splits (glossary **Split**, **Pending split**). A Split belongs to its
// Security and applies to every Holding in it, so each change is checked against every
// Transaction: one that would take a Holding below zero at any point is refused, like a
// Transaction write. A provider Split is never deleted: the user's edit, delete or dismiss leaves
// it `dismissed`, and the Daily update skips any ex-date that already has a row.

type SplitChange =
	| { kind: 'create'; values: SplitValues }
	| { kind: 'update'; id: string; values: SplitValues }
	| { kind: 'delete' | 'accept' | 'dismiss'; id: string };

const refuse = (status: 404 | 409, text: string): WriteResult => ({ ok: false, status, text });

/** The ratio sides as canonical decimal strings. */
function canonical(values: SplitValues): SplitValues {
	const side = (input: string) => {
		const parsed = parseDecimal(input, QUANTITY_DP);
		if (parsed === null) throw new Error(`Unvalidated ratio reached the write: "${input}"`);
		return parsed;
	};
	return { ...values, numerator: side(values.numerator), denominator: side(values.denominator) };
}

/** Whether every stored Transaction still derives with `applied` as the applied Splits. */
function guard(db: SyncDb, userId: string, applied: HoldingSplit[]): WriteResult {
	const derived = deriveHoldings(transactionQueries.allForDerivation(db), applied);
	if ('belowZero' in derived) return refuse(409, belowZeroText(db, userId, derived.belowZero));
	return { ok: true };
}

const sameSplit = (a: HoldingSplit) => (b: HoldingSplit) =>
	a.securityId === b.securityId &&
	a.exDate === b.exDate &&
	a.numerator === b.numerator &&
	a.denominator === b.denominator;

/** Applies `change` if it keeps every Holding at or above zero. */
export function writeSplit(userId: string, change: SplitChange): WriteResult {
	return getDb().transaction((db) => {
		const existing = change.kind === 'create' ? undefined : splitQueries.findById(db, change.id);
		if (change.kind !== 'create' && !existing) {
			return refuse(404, 'That split no longer exists. Refresh the page.');
		}
		const values = 'values' in change ? canonical(change.values) : undefined;
		if (values) {
			if (!securityQueries.findById(db, values.securityId)) {
				return refuse(404, 'That security no longer exists. Refresh the page.');
			}
			if (splitQueries.liveOn(db, values.securityId, values.exDate, existing?.id)) {
				return refuse(
					409,
					`There's already a split of that security on ${formatLocalTimestamp(values.exDate)}. ` +
						'Edit that one instead.'
				);
			}
		}
		if ((change.kind === 'accept' || change.kind === 'dismiss') && existing?.status !== 'pending') {
			return refuse(409, 'That split is no longer pending. Refresh the page.');
		}

		// The applied Splits after the change.
		let applied = splitQueries.applied(db);
		if (existing?.status === 'applied') applied = applied.filter((s) => !sameSplit(existing)(s));
		if (values) applied.push(values);
		if (change.kind === 'accept' && existing) applied.push(existing);
		const checked = guard(db, userId, applied);
		if (!checked.ok) return checked;

		// A provider Split is never deleted or rewritten: it is left dismissed, and an edit becomes
		// the user's own Split.
		const provider = existing?.source === 'provider';
		if (change.kind === 'update' && values && !provider) {
			splitQueries.update(db, change.id, values);
		} else if (change.kind === 'delete' && !provider) splitQueries.delete(db, change.id);
		else if (change.kind === 'accept') splitQueries.setStatus(db, change.id, 'applied');
		else if (change.kind !== 'create') splitQueries.setStatus(db, change.id, 'dismissed');
		if ((change.kind === 'create' || (change.kind === 'update' && provider)) && values) {
			splitQueries.insert(db, { ...values, source: 'user', status: 'applied' });
		}
		return { ok: true };
	});
}

/**
 * Stores the provider's Splits of `security` for every ex-date that has no row yet (so nothing the
 * user changed comes back). A whole-number ratio applies itself unless that would take a Holding
 * below zero; any other ratio, or that one, waits as a Pending split.
 */
export function storeProviderSplits(security: Security, splits: ProviderSplit[]): void {
	getDb().transaction((db) => {
		const known = splitQueries.exDates(db, security.id);
		const transactions = transactionQueries.allForDerivation(db);
		const applied = splitQueries.applied(db);
		for (const split of splits) {
			if (known.has(split.exDate)) continue;
			known.add(split.exDate);
			const values = {
				securityId: security.id,
				exDate: split.exDate,
				numerator: dec(split.numerator).toString(),
				denominator: dec(split.denominator).toString()
			};
			const fits =
				isWholeRatio(values.numerator, values.denominator) &&
				deriveHoldings(transactions, [...applied, values]).ok;
			if (fits) applied.push(values);
			splitQueries.insert(db, {
				...values,
				source: 'provider',
				status: fits ? 'applied' : 'pending'
			});
		}
	});
}
