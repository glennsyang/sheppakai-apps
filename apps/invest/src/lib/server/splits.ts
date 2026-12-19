import { dec, parseDecimal, QUANTITY_DP } from '#lib/decimal.js';
import type { Security } from '#lib/securities.js';
import { isWholeRatio } from '#lib/splits.js';
import { formatLocalTimestamp } from '#lib/utils/dates.js';

import { getDb } from './db/index';
import { securityQueries, splitQueries, transactionQueries } from './db/queries';
import type { SyncDb } from './db/queries/transactions';
import { deriveHoldings, type HoldingSplit } from './holdings/derive';
import type { ProviderSplit } from './market-data/types';
import { belowZeroText } from './transactions';
import { type Refusal, refuse, type SavedResult } from './write-result';

// Storing and changing Splits (glossary **Split**, **Pending split**). A Split belongs to its
// Security and applies to every Holding in it, so each change is checked against every
// Transaction: one that would take a Holding below zero at any point is refused, like a
// Transaction write. A provider Split is never deleted: the user's edit, delete or dismiss leaves
// it `dismissed`, and the Daily update skips any ex-date that already has a row.

export type SplitChange =
	| { kind: 'create'; values: HoldingSplit }
	| { kind: 'update'; id: string; values: HoldingSplit }
	| { kind: 'delete' | 'accept' | 'dismiss'; id: string };

/** The ratio sides as canonical decimal strings. */
function canonicalRatio(values: HoldingSplit): HoldingSplit {
	const side = (input: string) => {
		const parsed = parseDecimal(input, QUANTITY_DP);
		if (parsed === null) throw new Error(`Unvalidated ratio reached the write: "${input}"`);
		return parsed;
	};
	return { ...values, numerator: side(values.numerator), denominator: side(values.denominator) };
}

/** Refuses `applied` as the applied Splits when a stored Transaction no longer derives with them. */
function guard(db: SyncDb, userId: string, applied: HoldingSplit[]): Refusal | undefined {
	const derived = deriveHoldings(transactionQueries.allForDerivation(db), applied);
	return 'belowZero' in derived
		? refuse(409, belowZeroText(db, userId, derived.belowZero), 'below_zero')
		: undefined;
}

const sameSplit = (a: HoldingSplit) => (b: HoldingSplit) =>
	a.securityId === b.securityId &&
	a.exDate === b.exDate &&
	a.numerator === b.numerator &&
	a.denominator === b.denominator;

/**
 * Applies `change` if it keeps every Holding at or above zero. Editing a provider Split answers
 * the id of the user's own Split that replaces it.
 */
export function writeSplit(userId: string, change: SplitChange): SavedResult {
	return getDb().transaction((db) => {
		const existing = change.kind === 'create' ? undefined : splitQueries.findById(db, change.id);
		if (change.kind !== 'create' && !existing) {
			return refuse(404, 'That split no longer exists.');
		}
		// A dismissed row only keeps the Daily update from bringing a Split back: it isn't one the
		// user can still edit or delete.
		if (
			(change.kind === 'update' || change.kind === 'delete') &&
			existing?.status === 'dismissed'
		) {
			return refuse(404, 'That split no longer exists.');
		}
		const values = 'values' in change ? canonicalRatio(change.values) : undefined;
		if (values) {
			if (!securityQueries.findById(db, values.securityId)) {
				return refuse(404, 'That security no longer exists.');
			}
			if (splitQueries.liveOn(db, values.securityId, values.exDate, existing?.id)) {
				return refuse(
					409,
					`There's already a split of that security on ${formatLocalTimestamp(values.exDate)}. ` +
						'Edit that one instead.',
					'split_exists'
				);
			}
		}
		if ((change.kind === 'accept' || change.kind === 'dismiss') && existing?.status !== 'pending') {
			return refuse(409, 'That split is no longer pending.', 'not_pending');
		}

		// The applied Splits after the change.
		let applied = splitQueries.applied(db);
		if (existing?.status === 'applied') applied = applied.filter((s) => !sameSplit(existing)(s));
		if (values) applied.push(values);
		if (change.kind === 'accept' && existing) applied.push(existing);
		const refused = guard(db, userId, applied);
		if (refused) return refused;

		// A provider Split is never deleted or rewritten: it is left dismissed, and an edit becomes
		// the user's own Split.
		const provider = existing?.source === 'provider';
		if (change.kind === 'update' && values && !provider) {
			splitQueries.update(db, change.id, values);
		} else if (change.kind === 'delete' && !provider) splitQueries.delete(db, change.id);
		else if (change.kind === 'accept') splitQueries.setStatus(db, change.id, 'applied');
		else if (change.kind !== 'create') splitQueries.setStatus(db, change.id, 'dismissed');
		if ((change.kind === 'create' || (change.kind === 'update' && provider)) && values) {
			const id = splitQueries.insert(db, { ...values, source: 'user', status: 'applied' });
			return { ok: true, id };
		}
		if (!existing) throw new Error('A Split write had nothing to change');
		return { ok: true, id: existing.id };
	});
}

/**
 * How far apart two ex-dates of one Security can be and still be the same split, its date moved
 * after it was announced.
 */
const MOVE_WINDOW_DAYS = 30;

const daysApart = (a: string, b: string) =>
	Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;

/**
 * Stores the provider's Splits of `security` (its whole history) for every ex-date that has no row
 * yet, so nothing the user changed comes back. A whole-number ratio applies itself unless that
 * would take a Holding below zero; any other ratio, or that one, waits as a Pending split.
 *
 * A new ex-date within `MOVE_WINDOW_DAYS` of a stored one is the same split moved:
 * - near an untouched provider row the provider no longer reports, it replaces that row (an empty
 *   or partial answer removes nothing, since only a replacement does);
 * - near an applied or pending row the user entered, it waits as pending, never applying twice.
 */
export function storeProviderSplits(security: Security, splits: ProviderSplit[]): void {
	getDb().transaction((db) => {
		const rows = splitQueries.forSecurity(db, security.id);
		const reported = new Set(splits.map((s) => s.exDate));
		const known = new Set(rows.map((r) => r.exDate));
		const transactions = transactionQueries.allForDerivation(db);
		let applied = splitQueries.applied(db);
		const near = (exDate: string, row: (typeof rows)[number]) =>
			row.status !== 'dismissed' && daysApart(row.exDate, exDate) <= MOVE_WINDOW_DAYS;

		for (const split of splits) {
			if (known.has(split.exDate)) continue;
			known.add(split.exDate);
			const values = {
				securityId: security.id,
				exDate: split.exDate,
				numerator: dec(split.numerator).toString(),
				denominator: dec(split.denominator).toString()
			};

			const moved = rows.find(
				(r) => r.source === 'provider' && !reported.has(r.exDate) && near(split.exDate, r)
			);
			const userNear = rows.some((r) => r.source === 'user' && near(split.exDate, r));
			// The applied Splits once the moved row is gone.
			const without = moved ? applied.filter((s) => !sameSplit(moved)(s)) : applied;

			const fits =
				!userNear &&
				isWholeRatio(values.numerator, values.denominator) &&
				deriveHoldings(transactions, [...without, values]).ok;
			// The moved row goes unless the Holdings need it (post-split sells entered against it).
			if (moved && (fits || deriveHoldings(transactions, without).ok)) {
				splitQueries.delete(db, moved.id);
				rows.splice(rows.indexOf(moved), 1);
				applied = without;
			}
			if (fits) applied.push(values);
			splitQueries.insert(db, {
				...values,
				source: 'provider',
				status: fits ? 'applied' : 'pending'
			});
		}
	});
}
