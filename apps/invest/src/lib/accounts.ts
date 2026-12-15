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

/**
 * An Account's base currency. It never enters Holdings or performance maths (ADR 0001); Cash is
 * counted in it (ADR 0003).
 */
export const BASE_CURRENCIES = ['CAD', 'USD'] as const;
export type BaseCurrency = (typeof BASE_CURRENCIES)[number];

export const ACCOUNT_NAME_MAX = 60;

/** What the user enters for an Account. */
export type AccountValues = { name: string; type: AccountType; baseCurrency: BaseCurrency };

/** An Account's cash start (glossary **Cash start**): `date` is `YYYY-MM-DD`, `amount` a decimal string. */
export type CashStart = { date: string; amount: string };

/** An Account as the page lists it. */
export type Account = AccountValues & {
	id: string;
	/** `null` while Cash isn't counted: the Account shows no Cash. */
	cashStart: CashStart | null;
};
