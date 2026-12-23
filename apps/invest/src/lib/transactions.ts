const SECURITY_TRANSACTION_TYPES = ['buy', 'sell', 'dividend'] as const;
export type SecurityTransactionType = (typeof SECURITY_TRANSACTION_TYPES)[number];

/** These never enter Holdings or any performance figure (ADR 0003). */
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

export const CASH_TRANSACTION_ACTIONS: Record<CashTransactionType, string> = {
	deposit: 'Add cash',
	withdrawal: 'Remove cash',
	cash_correction: 'Set cash to'
};

export const CASH_SAVED_MESSAGES: Record<CashTransactionType, string> = {
	deposit: 'Cash added.',
	withdrawal: 'Cash removed.',
	cash_correction: 'Cash set.'
};

export const TRANSACTION_NOTE_MAX = 200;

/**
 * Amounts are canonical decimal strings; fields a type doesn't use are zero. A Cash transaction has
 * no Security and an FX rate of 1; a Cash correction's `amount` is a signed difference.
 */
export type TransactionValues = {
	type: TransactionType;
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
