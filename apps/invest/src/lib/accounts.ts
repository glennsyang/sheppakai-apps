// Account types and base currencies, shared by the schema, the form schemas and the page.

export const ACCOUNT_TYPES = ['tfsa', 'rrsp', 'fhsa', 'non_registered', 'other'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
	tfsa: 'TFSA',
	rrsp: 'RRSP',
	fhsa: 'FHSA',
	non_registered: 'Non-registered',
	other: 'Other'
};

/** An Account's base currency is a label only: it never enters the maths. */
export const BASE_CURRENCIES = ['CAD', 'USD'] as const;
export type BaseCurrency = (typeof BASE_CURRENCIES)[number];

export const ACCOUNT_NAME_MAX = 60;

/** What the user enters for an Account. */
export type AccountValues = { name: string; type: AccountType; baseCurrency: BaseCurrency };

/** An Account as the page lists it. */
export type Account = AccountValues & { id: string };
