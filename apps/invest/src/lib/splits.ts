import { dec } from './decimal';

// Splits and consolidations (glossary **Split**, **Pending split**), shared by the schema, the
// Daily update, the form schemas and the pages.

/** Who reported a Split: the Market data provider, or the user (added or edited by hand). */
export const SPLIT_SOURCES = ['provider', 'user'] as const;

/**
 * `applied` Splits change Holdings; a `pending` one has no effect until accepted; a `dismissed`
 * one never does. A provider Split the user dismissed, edited or deleted stays as a `dismissed` row,
 * so the Daily update neither overwrites nor re-inserts it.
 */
export const SPLIT_STATUSES = ['applied', 'pending', 'dismissed'] as const;

/** Whole numbers on both sides (2/1, 3/2, 1/10): a provider Split that applies itself. */
export function isWholeRatio(numerator: string, denominator: string): boolean {
	const whole = (n: string) => dec(n).gt(0) && dec(n).round(0).eq(dec(n));
	return whole(numerator) && whole(denominator);
}

/** `'2'`, `'1'` → `'2-for-1'`; a consolidation reads `'1-for-10'`. */
export function formatRatio(numerator: string, denominator: string): string {
	return `${numerator}-for-${denominator}`;
}
