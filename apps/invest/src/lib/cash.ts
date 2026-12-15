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
 * What could I buy, as a sentence: "$25.00 buys 0.555555 XEQT". USD Cash says so, as the rest of
 * the app reads as CAD.
 */
export function couldBuyText(
	chosen: { cash: string; baseCurrency: BaseCurrency },
	shares: string,
	ticker: string
): string {
	const usd = chosen.baseCurrency === 'USD' ? ' USD' : '';
	return `${formatCash(chosen.cash).text}${usd} buys ${shares} ${ticker}`;
}
