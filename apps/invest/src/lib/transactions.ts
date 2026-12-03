// Transaction types and limits, shared by the schema, the form schemas and the page.

export const TRANSACTION_TYPES = ['buy', 'sell', 'dividend'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** The types the Buy/Sell form offers; a Dividend has its own form. */
export const TRADE_TYPES = ['buy', 'sell'] as const;
export type TradeType = (typeof TRADE_TYPES)[number];

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
	buy: 'Buy',
	sell: 'Sell',
	dividend: 'Dividend'
};

export const TRANSACTION_NOTE_MAX = 200;

/**
 * A stored Transaction's values. Amounts are canonical decimal strings. A Buy or Sell keeps
 * `amount` and `withholdingTax` at zero; a Dividend keeps `quantity`, `price` and `commission` at
 * zero and records the net `amount` received (native, total) and the `withholdingTax` deducted.
 */
export type TransactionValues = {
	type: TransactionType;
	/** `YYYY-MM-DD`. */
	date: string;
	accountId: string;
	securityId: string;
	quantity: string;
	price: string;
	commission: string;
	amount: string;
	withholdingTax: string;
	fxRate: string;
	note: string | null;
};
