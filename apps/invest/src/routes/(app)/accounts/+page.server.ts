import { message, superValidate, type SuperValidated } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { dec } from '#lib/decimal.js';
import {
	clearCashStartSchema,
	createAccountSchema,
	createCashTransactionSchema,
	deleteAccountSchema,
	setCashStartSchema,
	updateAccountSchema
} from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { handleDomainAction } from '#lib/server/actions/domain-action.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { handleTransactionWrite } from '#lib/server/actions/guarded-write.js';
import { investmentAccountQueries, transactionQueries } from '#lib/server/db/queries/index.js';
import { cashByAccountForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { CASH_SAVED_MESSAGES } from '#lib/transactions.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { Actions, PageServerLoad } from './$types';

/**
 * `handleDomainAction` for a write to one of the user's Accounts. `write` returns `false` when
 * the user has no Account with the posted id (deleted in another tab, or not theirs), which
 * answers 404 in place of the success message.
 */
async function handleAccountWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	write: () => Promise<boolean>,
	options: Parameters<typeof handleDomainAction>[2]
) {
	let found = true;
	const result = await handleDomainAction(
		form,
		async () => {
			found = await write();
		},
		options
	);
	if (found) return result;
	return message(
		form,
		{ type: 'error', text: 'That account no longer exists. Refresh the page.' },
		{ status: 404 }
	);
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const createForm = await superValidate(zod4(createAccountSchema));
	const today = todayInAppTimeZone();

	try {
		return { accounts: cashByAccountForUser(user.id), createForm, today };
	} catch (error) {
		logger.error('Failed to load accounts:', error, { userId: user.id });
		return {
			accounts: [],
			createForm,
			today,
			loadError: 'Failed to load your accounts. Please try refreshing the page.'
		};
	}
};

export const actions: Actions = {
	createAccount: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(createAccountSchema));
		if (!form.valid) return invalidForm(form);

		return handleDomainAction(form, () => investmentAccountQueries.create(user.id, form.data), {
			loggerContext: 'Failed to create account',
			fallbackMessage: 'Could not create that account. Please try again.',
			successMessage: `${form.data.name} added.`,
			logFields: { userId: user.id }
		});
	}),
	updateAccount: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(updateAccountSchema));
		if (!form.valid) return invalidForm(form);

		const { id, ...values } = form.data;
		let locked: 'cashStartSet' | 'cashTransactions' | undefined;
		const result = await handleAccountWrite(
			form,
			async () => {
				const outcome = await investmentAccountQueries.update(user.id, id, values);
				if (outcome === 'cashStartSet' || outcome === 'cashTransactions') locked = outcome;
				return outcome !== 'notFound';
			},
			{
				loggerContext: 'Failed to update account',
				fallbackMessage: 'Could not save that account. Please try again.',
				successMessage: `${form.data.name} saved.`,
				logFields: { userId: user.id, accountId: id }
			}
		);
		if (!locked) return result;
		// The cash start's opening amount and every Cash transaction are in the current base
		// currency (ADR 0003): a new one would silently reinterpret them.
		return message(
			form,
			{
				type: 'error',
				text:
					locked === 'cashStartSet'
						? 'This account has a cash start in its current currency. Clear the cash start first, then change the base currency.'
						: 'This account has cash transactions (deposits, withdrawals or cash corrections) in its current currency. Delete them first, then change the base currency.'
			},
			{ status: 409 }
		);
	}),
	/** Sets or moves the cash start; Cash is then counted from it (ADR 0003). */
	setCashStart: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(setCashStartSchema));
		if (!form.valid) return invalidForm(form);

		const { id, date, amount } = form.data;
		return handleAccountWrite(
			form,
			() =>
				investmentAccountQueries.setCashStart(user.id, id, {
					date,
					amount: dec(amount).toString()
				}),
			{
				loggerContext: 'Failed to set cash start',
				fallbackMessage: 'Could not save the cash start. Please try again.',
				successMessage: 'Cash start saved.',
				logFields: { userId: user.id, accountId: id }
			}
		);
	}),
	/** Clears the cash start, so the Account shows no Cash. */
	clearCashStart: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(clearCashStartSchema));
		if (!form.valid) return invalidForm(form);

		return handleAccountWrite(
			form,
			() => investmentAccountQueries.setCashStart(user.id, form.data.id, null),
			{
				loggerContext: 'Failed to clear cash start',
				fallbackMessage: 'Could not clear the cash start. Please try again.',
				successMessage: 'Cash start cleared.',
				logFields: { userId: user.id, accountId: form.data.id }
			}
		);
	}),
	/**
	 * Add cash (Deposit), Remove cash (Withdrawal) or Set cash to (Cash correction, stored as the
	 * difference from the Cash just before it). Goes through the Transaction write path.
	 */
	createCashTransaction: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(createCashTransactionSchema));
		if (!form.valid) return invalidForm(form);

		return handleTransactionWrite(
			form,
			user.id,
			{ kind: 'create', values: form.data },
			{
				loggerContext: 'Failed to record cash transaction',
				fallbackMessage: 'Could not save that. Please try again.',
				successMessage: CASH_SAVED_MESSAGES[form.data.type],
				logFields: { userId: user.id, accountId: form.data.accountId }
			}
		);
	}),
	deleteAccount: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(deleteAccountSchema));
		if (!form.valid) return invalidForm(form);

		// Holdings are derived from Transactions, so an Account that has any can't go quietly.
		let hasTransactions = false;
		const result = await handleAccountWrite(
			form,
			async () => {
				hasTransactions = await transactionQueries.existsForAccount(user.id, form.data.id);
				return hasTransactions || investmentAccountQueries.delete(user.id, form.data.id);
			},
			{
				loggerContext: 'Failed to delete account',
				fallbackMessage: 'Could not delete that account. Please try again.',
				successMessage: 'Account deleted.',
				logFields: { userId: user.id, accountId: form.data.id }
			}
		);
		if (!hasTransactions) return result;
		return message(
			form,
			{
				type: 'error',
				text: 'This account has transactions. Delete them first, then delete the account.'
			},
			{ status: 409 }
		);
	})
};
