import { dec } from './decimal';

export const SPLIT_SOURCES = ['provider', 'user'] as const;

/**
 * Only `applied` Splits change Holdings. A `dismissed` provider row stays so the Daily update won't
 * re-insert it.
 */
export const SPLIT_STATUSES = ['applied', 'pending', 'dismissed'] as const;

/** Whole on both sides (2/1, 3/2, 1/10). */
export function isWholeRatio(numerator: string, denominator: string): boolean {
	const whole = (n: string) => dec(n).gt(0) && dec(n).round(0).eq(dec(n));
	return whole(numerator) && whole(denominator);
}

export function formatRatio(numerator: string, denominator: string): string {
	return `${numerator}-for-${denominator}`;
}
