// The glossary **FX rate** rule for a date: the rate stored for it, or the latest one before it
// (weekends and holidays have no row from most providers). Used to pre-fill transaction forms.

/** A stored USD/CAD rate: CAD for one USD on `date`. */
export type StoredFxRate = { date: string; rate: string };

/** The rate on or before `date` from `rates` (oldest first), or `undefined` if none is that old. */
export function fxRateOn(rates: readonly StoredFxRate[], date: string): string | undefined {
	// Binary search for the last row whose date is <= `date` (ISO dates sort as strings).
	let low = 0;
	let high = rates.length;
	while (low < high) {
		const mid = (low + high) >>> 1;
		if ((rates[mid]?.date ?? '') <= date) low = mid + 1;
		else high = mid;
	}
	return rates[low - 1]?.rate;
}
