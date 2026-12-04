import BigConstructor, { type Big } from 'big.js';

// The one decimal module. Amounts are stored as decimal strings in TEXT columns and never pass
// through a JS number for arithmetic: quantity 6 dp, price, commission and dividend amounts 4 dp,
// FX rate 6 dp.
// Derived figures keep full precision and are rounded to cents only for display.

export type Decimal = Big;

/** Our own `Big`, so its settings can't leak into or out of other callers of big.js. */
const D = BigConstructor();
D.DP = 20; // places kept by division (average cost)
D.RM = D.roundHalfUp;

export const QUANTITY_DP = 6;
export const PRICE_DP = 4;
/** A Dividend's amount received and withholding tax. */
export const AMOUNT_DP = 4;
export const FX_RATE_DP = 6;

export const ZERO: Decimal = D(0);

/** A stored decimal string (or a whole number) as a Decimal. */
export function dec(value: string | number): Decimal {
	return D(value);
}

/**
 * `input` as a canonical decimal string (`'1.50'` → `'1.5'`), or `null` when it isn't a plain
 * non-negative decimal with at most `maxDp` places. No signs, exponents or thousands separators.
 */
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

/** A decimal string rounded half-up to cents, with thousands separators: `'1234.565'` → `'1,234.57'`. */
export function formatMoney(value: string): string {
	// Round with big.js first; the number is then exact to the cent for the formatter.
	return money.format(Number(D(value).round(2).toFixed(2)));
}

/** `formatMoney` with an explicit sign: `'12.5'` → `'+12.50'`, `'-3'` → `'−3.00'`, zero unsigned. */
export function formatSignedMoney(value: string): string {
	const rounded = D(value).round(2);
	if (rounded.eq(0)) return formatMoney('0');
	return `${rounded.gt(0) ? '+' : '−'}${formatMoney(rounded.abs().toString())}`;
}

/** A fraction as a signed percentage to 1 dp: `'0.0523'` → `'+5.2%'`. */
export function formatPercent(fraction: string): string {
	const pct = D(fraction).times(100).round(1);
	if (pct.eq(0)) return '0.0%';
	return `${pct.gt(0) ? '+' : '−'}${pct.abs().toFixed(1)}%`;
}

/** `share ÷ total` as an unsigned percentage to 1 dp, or `'—'` when `total` is zero. */
export function formatShare(share: string, total: string): string {
	return D(total).gt(0) ? `${D(share).div(total).times(100).toFixed(1)}%` : '—';
}
