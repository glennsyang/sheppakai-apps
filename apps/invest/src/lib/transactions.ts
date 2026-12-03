// Transaction types and limits, shared by the schema, the form schemas and the page.

export const TRANSACTION_TYPES = ['buy', 'sell'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
	buy: 'Buy',
	sell: 'Sell'
};

export const TRANSACTION_NOTE_MAX = 200;

/** What the user enters for a Buy or Sell. Amounts are canonical decimal strings. */
export type TransactionValues = {
	type: TransactionType;
	/** `YYYY-MM-DD`. */
	date: string;
	accountId: string;
	securityId: string;
	quantity: string;
	price: string;
	commission: string;
	fxRate: string;
	note: string | null;
};
