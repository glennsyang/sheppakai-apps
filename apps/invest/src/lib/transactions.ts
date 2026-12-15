// Transaction types and limits, shared by the schema, the form schemas and the page.

/** The types that belong to a Security and enter Holdings: a Buy, Sell or Dividend. */
const SECURITY_TRANSACTION_TYPES = ['buy', 'sell', 'dividend'] as const;
export type SecurityTransactionType = (typeof SECURITY_TRANSACTION_TYPES)[number];

/**
 * The types that only move Cash (ADR 0003): a dated amount in the Account's base currency, with
 * no Security. They never enter Holdings or any performance figure.
 */
export const CASH_TRANSACTION_TYPES = ['deposit', 'withdrawal', 'cash_correction'] as const;
export type CashTransactionType = (typeof CASH_TRANSACTION_TYPES)[number];

export const TRANSACTION_TYPES = [
	...SECURITY_TRANSACTION_TYPES,
	...CASH_TRANSACTION_TYPES
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export function isCashTransactionType(type: TransactionType): type is CashTransactionType {
	return CASH_TRANSACTION_TYPES.some((t) => t === type);
}

/** The types the Buy/Sell form offers; a Dividend has its own form. */
export const TRADE_TYPES = ['buy', 'sell'] as const;
export type TradeType = (typeof TRADE_TYPES)[number];

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
	buy: 'Buy',
	sell: 'Sell',
	dividend: 'Dividend',
	deposit: 'Deposit',
	withdrawal: 'Withdrawal',
	cash_correction: 'Cash correction'
};

/** What the Accounts page calls each Cash transaction it records. */
export const CASH_TRANSACTION_ACTIONS: Record<CashTransactionType, string> = {
	deposit: 'Add cash',
	withdrawal: 'Remove cash',
	cash_correction: 'Set cash to'
};

/** The toast after a Cash transaction is saved. */
export const CASH_SAVED_MESSAGES: Record<CashTransactionType, string> = {
	deposit: 'Cash added.',
	withdrawal: 'Cash removed.',
	cash_correction: 'Cash set.'
};

export const TRANSACTION_NOTE_MAX = 200;

/**
 * A stored Transaction's values. Amounts are canonical decimal strings. A Buy or Sell keeps
 * `amount` and `withholdingTax` at zero; a Dividend keeps `quantity`, `price` and `commission` at
 * zero and records the net `amount` received (native, total) and the `withholdingTax` deducted.
 * A Cash transaction has no Security (`securityId` null), an FX rate of 1 and only an `amount` in
 * the Account's base currency: a Deposit's or Withdrawal's size (never negative), or a Cash
 * correction's signed difference.
 */
export type TransactionValues = {
	type: TransactionType;
	/** `YYYY-MM-DD`. */
	date: string;
	accountId: string;
	securityId: string | null;
	quantity: string;
	price: string;
	commission: string;
	amount: string;
	withholdingTax: string;
	fxRate: string;
	note: string | null;
};
