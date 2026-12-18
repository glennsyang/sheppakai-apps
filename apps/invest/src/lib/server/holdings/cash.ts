import type { BaseCurrency, CashStart } from '#lib/accounts.js';
import { dec, type Decimal, QUANTITY_DP, ZERO } from '#lib/decimal.js';
import type { Currency } from '#lib/securities.js';
import type { TransactionType } from '#lib/transactions.js';

import type { HoldingTransaction } from './derive';

/** What Cash derivation needs from an Account. */
export type CashAccount = {
	id: string;
	baseCurrency: BaseCurrency;
	cashStart: CashStart | null;
};

/**
 * What Cash derivation needs from a stored Transaction, with its Security's native currency:
 * `null` for a Cash transaction, which has no Security and is in the Account's base currency.
 */
export type CashTransaction = Pick<
	HoldingTransaction,
	'accountId' | 'date' | 'quantity' | 'price' | 'commission' | 'amount' | 'fxRate'
> & { type: TransactionType; currency: Currency | null };

/**
 * An Account's Cash in its base currency (glossary **Cash**, ADR 0003): the cash start's opening
 * amount, plus Deposits, Sells (proceeds after Commission) and Dividends (net), minus Withdrawals
 * and Buys (cost including Commission), plus Cash corrections (their signed difference), each dated
 * on or after the cash start. A USD Transaction in a CAD Account converts at its own FX rate
 * (ADR 0001). Never refused below zero.
 *
 * `null` means no Cash to show, never $0: the Account has no cash start, or a CAD Transaction in a
 * USD Account has no USD rate to convert at (its FX rate is CAD per CAD, so 1).
 */
export function deriveCash(account: CashAccount, transactions: CashTransaction[]): Decimal | null {
	const start = account.cashStart;
	if (!start) return null;
	let cash = dec(start.amount);
	for (const t of transactions) {
		if (t.accountId !== account.id || t.date < start.date) continue;
		const movement = cashMovement(t);
		if (t.currency === null || t.currency === account.baseCurrency) cash = cash.plus(movement);
		else if (account.baseCurrency === 'CAD') cash = cash.plus(movement.times(t.fxRate));
		else return null;
	}
	return cash;
}

/**
 * What a Transaction adds to (or, negative, takes from) cash, in its Security's currency, or the
 * Account's base currency for a Cash transaction.
 */
function cashMovement(t: CashTransaction): Decimal {
	const gross = dec(t.quantity).times(t.price);
	switch (t.type) {
		case 'buy':
			return gross.plus(t.commission).times(-1);
		case 'sell':
			return gross.minus(t.commission);
		case 'dividend':
		case 'deposit':
		case 'cash_correction':
			return dec(t.amount);
		case 'withdrawal':
			return dec(t.amount).times(-1);
	}
}

/** Where a Transaction sits in date order: its date, then the order it was entered in. */
export type CashPosition = { date: string; entryOrder: number };

/**
 * The Account's Cash just before `at`: counting only Transactions dated before it, or on its date
 * and entered before it. A Cash correction records the difference from this (glossary **Cash
 * correction**), so Cash right after it is the amount typed. `null` as for `deriveCash`.
 */
export function cashBefore(
	account: CashAccount,
	transactions: (CashTransaction & CashPosition)[],
	at: CashPosition
): Decimal | null {
	return deriveCash(
		account,
		transactions.filter(
			(t) => t.date < at.date || (t.date === at.date && t.entryOrder < at.entryOrder)
		)
	);
}

/**
 * The dashboard's Cash total in CAD over the Accounts with a cash start, or `null` when none has
 * one. A USD Account's Cash converts at the latest stored USD/CAD (`usdCad`); with none stored it
 * is left out and counted in `awaitingUsdCad`. An Account whose Cash can't be worked out (`cash`
 * null despite a cash start, see `deriveCash`) is left out and counted in `uncountable`, so the
 * total never silently drops it.
 */
export function totalCashCad(
	accounts: { baseCurrency: BaseCurrency; cashStart: CashStart | null; cash: Decimal | null }[],
	usdCad: string | null
): { totalCad: string; awaitingUsdCad: number; uncountable: number } | null {
	const started = accounts.filter((a) => a.cashStart !== null);
	if (started.length === 0) return null;
	let total = ZERO;
	let awaitingUsdCad = 0;
	let uncountable = 0;
	for (const { baseCurrency, cash } of started) {
		if (cash === null) uncountable += 1;
		else if (baseCurrency === 'CAD') total = total.plus(cash);
		else if (usdCad === null) awaitingUsdCad += 1;
		else total = total.plus(cash.times(usdCad));
	}
	return { totalCad: total.toString(), awaitingUsdCad, uncountable };
}

/** What `sharesCashBuys` needs: an Account's Cash and a Security's latest close. */
type CouldBuyInput = {
	/** The Account's Cash in its base currency; `null` with no cash start. */
	cash: Decimal | null;
	/** The Security's latest close in its native currency; `null` awaiting a price. */
	close: string | null;
	/** The Security's native currency. */
	currency: Currency;
	baseCurrency: BaseCurrency;
	/** The latest stored USD/CAD (CAD per USD); `null` with none stored. */
	usdCad: string | null;
};

/**
 * What could I buy: how many shares the Account's Cash buys at the Security's latest close,
 * fractional to 6 dp rounded down (Commission assumed zero: Wealthsimple charges none). Cash in a
 * different currency from the Security's converts at the latest USD/CAD. `null`, never `'0'`
 * for want of data, when there is no close, no Cash, Cash ≤ 0, or no USD/CAD to convert at.
 */
export function sharesCashBuys({
	cash,
	close,
	currency,
	baseCurrency,
	usdCad
}: CouldBuyInput): string | null {
	if (cash === null || cash.lte(0) || close === null || dec(close).lte(0)) return null;
	let native = cash;
	if (currency !== baseCurrency) {
		if (usdCad === null || dec(usdCad).lte(0)) return null;
		native = baseCurrency === 'CAD' ? cash.div(usdCad) : cash.times(usdCad);
	}
	// Rounding mode 0 is big.js's round down: a share Cash can't quite pay for is never shown.
	return native.div(close).round(QUANTITY_DP, 0).toString();
}
