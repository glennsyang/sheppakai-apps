import { z } from 'zod';

import { ACCOUNT_NAME_MAX, ACCOUNT_TYPES, BASE_CURRENCIES } from '../accounts';
import { AMOUNT_DP } from '../decimal';
import { decimalField, isoDate } from './transactions';

const accountName = z
	.string()
	.trim()
	.min(1, 'Give the account a name')
	.max(ACCOUNT_NAME_MAX, `Keep it to ${ACCOUNT_NAME_MAX} characters or fewer`);

export const createAccountSchema = z.object({
	name: accountName,
	type: z.enum(ACCOUNT_TYPES, { error: 'Choose an account type' }),
	baseCurrency: z.enum(BASE_CURRENCIES, { error: 'Choose CAD or USD' })
});

const accountId = z.string().min(1, 'Account ID is required');

export const updateAccountSchema = createAccountSchema.extend({ id: accountId });

export const deleteAccountSchema = z.object({ id: accountId });

/** An Account's cash start: the date Cash is counted from and its opening amount (base currency). */
export const setCashStartSchema = z.object({
	id: accountId,
	date: isoDate,
	amount: decimalField('opening amount', AMOUNT_DP, { positive: false })
});

export const clearCashStartSchema = z.object({ id: accountId });
