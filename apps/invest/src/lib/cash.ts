import { dec, formatMoney } from '#lib/decimal.js';

/**
 * Cash as shown: to the cent with a leading `−` below zero. `belowZero` (after rounding, so a
 * figure shown as $0.00 is never red) marks it for red: Cash below zero is shown, never refused
 * (ADR 0003).
 */
export function formatCash(cash: string): { text: string; belowZero: boolean } {
	const belowZero = dec(cash).round(2).lt(0);
	return { belowZero, text: `${belowZero ? '−' : ''}$${formatMoney(dec(cash).abs().toString())}` };
}
