import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import {
	clearCashStartSchema,
	createAccountSchema,
	createCashTransactionSchema,
	deleteAccountSchema,
	setCashStartSchema,
	updateAccountSchema
} from '#lib/formSchemas/index.js';
import { deleteAccount, setCashStart, updateAccount } from '#lib/server/accounts.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { handleDomainAction } from '#lib/server/actions/domain-action.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { handleGuardedWrite, handleTransactionWrite } from '#lib/server/actions/guarded-write.js';
import { investmentAccountQueries } from '#lib/server/db/queries/index.js';
import { cashByAccountForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { CASH_SAVED_MESSAGES } from '#lib/transactions.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { Actions, PageServerLoad } from './$types';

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
		return handleGuardedWrite(form, () => updateAccount(user.id, id, values), {
			loggerContext: 'Failed to update account',
			fallbackMessage: 'Could not save that account. Please try again.',
			successMessage: `${form.data.name} saved.`,
			logFields: { userId: user.id, accountId: id }
		});
	}),
	/** Sets or moves the cash start; Cash is then counted from it (ADR 0003). */
	setCashStart: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(setCashStartSchema));
		if (!form.valid) return invalidForm(form);

		const { id, date, amount } = form.data;
		return handleGuardedWrite(form, () => setCashStart(user.id, id, { date, amount }), {
			loggerContext: 'Failed to set cash start',
			fallbackMessage: 'Could not save the cash start. Please try again.',
			successMessage: 'Cash start saved.',
			logFields: { userId: user.id, accountId: id }
		});
	}),
	/** Clears the cash start, so the Account shows no Cash. */
	clearCashStart: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(clearCashStartSchema));
		if (!form.valid) return invalidForm(form);

		return handleGuardedWrite(form, () => setCashStart(user.id, form.data.id, null), {
			loggerContext: 'Failed to clear cash start',
			fallbackMessage: 'Could not clear the cash start. Please try again.',
			successMessage: 'Cash start cleared.',
			logFields: { userId: user.id, accountId: form.data.id }
		});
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

		return handleGuardedWrite(form, () => deleteAccount(user.id, form.data.id), {
			loggerContext: 'Failed to delete account',
			fallbackMessage: 'Could not delete that account. Please try again.',
			successMessage: 'Account deleted.',
			logFields: { userId: user.id, accountId: form.data.id }
		});
	})
};
