import type { BaseCurrency, CashStart } from '#lib/accounts.js';
import { dec, type Decimal, QUANTITY_DP, ZERO } from '#lib/decimal.js';
import type { Currency } from '#lib/securities.js';
import type { TransactionType } from '#lib/transactions.js';

import type { HoldingTransaction } from './derive';

export type CashAccount = {
	id: string;
	baseCurrency: BaseCurrency;
	cashStart: CashStart | null;
};

export type CashTransaction = Pick<
	HoldingTransaction,
	'accountId' | 'date' | 'quantity' | 'price' | 'commission' | 'amount' | 'fxRate'
> & { type: TransactionType; currency: Currency | null };

/**
 * Never refused below zero (ADR 0003). `null` means no Cash to show, never $0: no cash start, or a
 * CAD Transaction in a USD Account, which has no USD rate to convert at.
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

export type CashPosition = { date: string; entryOrder: number };

/** Counts Transactions dated before `at`, or on its date and entered before it. */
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
 * Accounts that can't be converted or worked out are counted in `awaitingUsdCad` and `uncountable`,
 * so the total never silently drops one.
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

type CouldBuyInput = {
	cash: Decimal | null;
	close: string | null;
	currency: Currency;
	baseCurrency: BaseCurrency;
	usdCad: string | null;
};

/**
 * Commission is assumed zero (Wealthsimple charges none). `null`, never `'0'`, for want of data or
 * Cash.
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
	// Rounds down: a share Cash can't quite pay for is never shown.
	return native.div(close).round(QUANTITY_DP, 0).toString();
}
