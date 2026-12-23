import type { BaseCurrency } from '#lib/accounts.js';
import { dec, formatMoney } from '#lib/decimal.js';

/** `belowZero` is judged after rounding, so a figure shown as $0.00 is never red. */
export function formatCash(cash: string): { text: string; belowZero: boolean } {
	const belowZero = dec(cash).round(2).lt(0);
	return { belowZero, text: `${belowZero ? '−' : ''}$${formatMoney(dec(cash).abs().toString())}` };
}

/** Names USD so it never reads as CAD. */
export function formatAccountCash(
	cash: string,
	baseCurrency: BaseCurrency
): { text: string; belowZero: boolean } {
	const shown = formatCash(cash);
	return { ...shown, text: baseCurrency === 'USD' ? `${shown.text} USD` : shown.text };
}

export function couldBuyText(
	chosen: { cash: string | null; baseCurrency: BaseCurrency } | null,
	shares: string | null,
	ticker: string
): string | null {
	if (chosen?.cash == null || shares === null) return null;
	return `${formatAccountCash(chosen.cash, chosen.baseCurrency).text} buys ${shares} ${ticker}`;
}
