export const ACCOUNT_TYPES = ['tfsa', 'rrsp', 'fhsa', 'non_registered', 'other'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
	tfsa: 'TFSA',
	rrsp: 'RRSP',
	fhsa: 'FHSA',
	non_registered: 'Non-registered',
	other: 'Other'
};

/** Never enters Holdings or performance maths (ADR 0001). */
export const BASE_CURRENCIES = ['CAD', 'USD'] as const;
export type BaseCurrency = (typeof BASE_CURRENCIES)[number];

export const ACCOUNT_NAME_MAX = 60;

export type AccountValues = { name: string; type: AccountType; baseCurrency: BaseCurrency };

export type CashStart = { date: string; amount: string };

export type Account = AccountValues & {
	id: string;
	cashStart: CashStart | null;
};
