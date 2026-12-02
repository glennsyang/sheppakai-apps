import { message, superValidate, type SuperValidated } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import {
	createAccountSchema,
	deleteAccountSchema,
	updateAccountSchema
} from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { handleDomainAction } from '#lib/server/actions/domain-action.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { investmentAccountQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';

import type { Actions, PageServerLoad } from './$types';

/** The user has no Account with the posted id (deleted in another tab, or not theirs). */
function accountNotFound<T extends Record<string, unknown>>(form: SuperValidated<T>) {
	return message(
		form,
		{ type: 'error', text: 'That account no longer exists. Refresh the page.' },
		{ status: 404 }
	);
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const createForm = await superValidate(zod4(createAccountSchema));

	try {
		const accounts = await investmentAccountQueries.listByUserId(user.id);
		return { accounts, createForm };
	} catch (error) {
		logger.error('Failed to load accounts:', error, { userId: user.id });
		return {
			accounts: [],
			createForm,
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

		let found = true;
		const result = await handleDomainAction(
			form,
			async () => {
				const { id, ...values } = form.data;
				found = await investmentAccountQueries.update(user.id, id, values);
			},
			{
				loggerContext: 'Failed to update account',
				fallbackMessage: 'Could not save that account. Please try again.',
				successMessage: `${form.data.name} saved.`,
				logFields: { userId: user.id, accountId: form.data.id }
			}
		);
		return found ? result : accountNotFound(form);
	}),
	// TODO(#468): refuse to delete an Account that has Transactions, with a clear
	// message. There is no Transactions table yet, so nothing to guard.
	deleteAccount: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(deleteAccountSchema));
		if (!form.valid) return invalidForm(form);

		let found = true;
		const result = await handleDomainAction(
			form,
			async () => {
				found = await investmentAccountQueries.delete(user.id, form.data.id);
			},
			{
				loggerContext: 'Failed to delete account',
				fallbackMessage: 'Could not delete that account. Please try again.',
				successMessage: 'Account deleted.',
				logFields: { userId: user.id, accountId: form.data.id }
			}
		);
		return found ? result : accountNotFound(form);
	})
};
