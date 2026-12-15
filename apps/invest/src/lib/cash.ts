import type { BaseCurrency } from '#lib/accounts.js';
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

/**
 * An Account's Cash as shown (`formatCash`), naming USD so it never reads as CAD, as the rest of
 * the app does.
 */
export function formatAccountCash(
	cash: string,
	baseCurrency: BaseCurrency
): { text: string; belowZero: boolean } {
	const shown = formatCash(cash);
	return { ...shown, text: baseCurrency === 'USD' ? `${shown.text} USD` : shown.text };
}

/**
 * What could I buy, as a sentence: "$25.00 buys 0.555555 XEQT". Takes the load's chosen Account
 * and quantity as they come; `null` when either is missing.
 */
export function couldBuyText(
	chosen: { cash: string | null; baseCurrency: BaseCurrency } | null,
	shares: string | null,
	ticker: string
): string | null {
	if (chosen?.cash == null || shares === null) return null;
	return `${formatAccountCash(chosen.cash, chosen.baseCurrency).text} buys ${shares} ${ticker}`;
}
