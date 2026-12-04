import type { Currency } from './securities';

// The glossary **FX rate** rule for a date: the rate stored for it, or the latest one before it
// (weekends and holidays have no row from most providers). Used to pre-fill transaction forms.

/** A stored USD/CAD rate: CAD for one USD on `date`. */
export type StoredFxRate = { date: string; rate: string };

/** The newest of `rows` (oldest first) dated on or before `date`, or `undefined` if none is that old. */
export function latestOnOrBefore<T extends { date: string }>(
	rows: readonly T[],
	date: string
): T | undefined {
	// Binary search for the last row whose date is <= `date` (ISO dates sort as strings).
	let low = 0;
	let high = rows.length;
	while (low < high) {
		const mid = (low + high) >>> 1;
		if ((rows[mid]?.date ?? '') <= date) low = mid + 1;
		else high = mid;
	}
	return rows[low - 1];
}

/** The rate on or before `date` from `rates` (oldest first), or `undefined` if none is that old. */
export function fxRateOn(rates: readonly StoredFxRate[], date: string): string | undefined {
	return latestOnOrBefore(rates, date)?.rate;
}

/**
 * The transaction forms' FX rate pre-fill (ADR 0001), shared by the Buy / Sell and Dividend
 * dialogs. `next` answers what the FX field should hold after a Security or date is chosen:
 * 1 for a CAD Security; for a USD one, the stored rate on or before the date, but only in place
 * of an empty field, a CAD 1, or this pre-fill's own last rate. A typed rate, or the stored rate
 * of a Transaction being edited, is never overwritten. Call `reset` each time a dialog opens.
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
