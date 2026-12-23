import BigConstructor, { type Big } from 'big.js';

// Amounts are stored as decimal strings and never pass through a JS number for arithmetic. Round to
// cents only for display.

export type Decimal = Big;

/** Our own `Big`, so its settings can't leak into or out of other callers. */
const D = BigConstructor();
D.DP = 20; // places kept by division (average cost)
D.RM = D.roundHalfUp;

export const QUANTITY_DP = 6;
export const PRICE_DP = 4;
export const AMOUNT_DP = 4;
export const FX_RATE_DP = 6;

export const ZERO: Decimal = D(0);

export function dec(value: string | number): Decimal {
	return D(value);
}

/** `null` when `input` isn't a plain non-negative decimal with at most `maxDp` places. */
export function parseDecimal(input: string, maxDp: number): string | null {
	const trimmed = input.trim();
	const match = /^(\d+)(?:\.(\d+))?$|^\.(\d+)$/.exec(trimmed);
	if (!match) return null;
	const places = match[2] ?? match[3] ?? '';
	if (places.length > maxDp) return null;
	return D(trimmed).toString();
}

const money = new Intl.NumberFormat('en-CA', {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2
});

export function formatMoney(value: string): string {
	// Rounded by big.js first, so the number is exact to the cent.
	return money.format(Number(D(value).round(2).toFixed(2)));
}

export function formatSignedMoney(value: string): string {
	const rounded = D(value).round(2);
	if (rounded.eq(0)) return formatMoney('0');
	return `${rounded.gt(0) ? '+' : '−'}${formatMoney(rounded.abs().toString())}`;
}

export function formatPercent(fraction: string): string {
	const pct = D(fraction).times(100).round(1);
	if (pct.eq(0)) return '0.0%';
	return `${pct.gt(0) ? '+' : '−'}${pct.abs().toFixed(1)}%`;
}

export function formatShare(share: string, total: string): string {
	return D(total).gt(0) ? `${D(share).div(total).times(100).toFixed(1)}%` : '—';
}
