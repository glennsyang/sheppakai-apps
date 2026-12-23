import type { Currency } from './securities';

// Weekends and holidays have no row, so take the latest rate before the date.

export type StoredFxRate = { date: string; rate: string };

export function latestOnOrBefore<T extends { date: string }>(
	rows: readonly T[],
	date: string
): T | undefined {
	let low = 0;
	let high = rows.length;
	while (low < high) {
		const mid = (low + high) >>> 1;
		if ((rows[mid]?.date ?? '') <= date) low = mid + 1;
		else high = mid;
	}
	return rows[low - 1];
}

export function fxRateOn(rates: readonly StoredFxRate[], date: string): string | undefined {
	return latestOnOrBefore(rates, date)?.rate;
}

/**
 * A typed rate, or the stored rate of a Transaction being edited, is never overwritten. Call
 * `reset` each time a dialog opens.
 */
export function createFxPrefill(rates: () => readonly StoredFxRate[]) {
	let prefilled: string | undefined;
	return {
		reset() {
			prefilled = undefined;
		},
		next(current: string, currency: Currency | undefined, date: string): string {
			if (currency === 'CAD') return '1';
			if (currency !== 'USD') return current;
			if (current !== '' && current !== '1' && current !== prefilled) return current;
			prefilled = fxRateOn(rates(), date) ?? '';
			return prefilled;
		}
	};
}
