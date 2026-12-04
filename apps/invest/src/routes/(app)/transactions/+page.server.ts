import { MAX_TRACKED_SECURITIES } from '$app/env/private';
import { message, superValidate, type SuperValidated } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import {
	createDividendSchema,
	createTransactionSchema,
	deleteTransactionSchema,
	updateDividendSchema,
	updateTransactionSchema
} from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { handleDomainAction } from '#lib/server/actions/domain-action.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { loadSecurityPicker, securityPickerActions } from '#lib/server/actions/security-picker.js';
import {
	investmentAccountQueries,
	securityQueries,
	priceQueries,
	transactionQueries
} from '#lib/server/db/queries/index.js';
import { realizedGainsForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import {
	type TransactionChange,
	type WriteResult,
	writeTransaction
} from '#lib/server/transactions.js';
import { TRANSACTION_TYPE_LABELS } from '#lib/transactions.js';

import type { Actions, PageServerLoad } from './$types';

/**
 * `handleDomainAction` around a guarded write: a refusal (below zero, the tracked cap, or a row
 * that no longer exists) answers its own status and reason in place of the success message.
 */
async function handleTransactionWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	userId: string,
	change: TransactionChange,
	options: Parameters<typeof handleDomainAction>[2]
) {
	// `as`: assigned inside the callback, which TypeScript cannot see when narrowing.
	let outcome = { ok: true } as WriteResult;
	const result = await handleDomainAction(
		form,
		async () => {
			outcome = writeTransaction(userId, change, { maxTracked: MAX_TRACKED_SECURITIES });
		},
		options
	);
	if (outcome.ok) return result;
	return message(form, { type: 'error', text: outcome.text }, { status: outcome.status });
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const picker = await loadSecurityPicker();

	try {
		const realized = realizedGainsForUser(user.id);
		const transactions = (await transactionQueries.listByUserId(user.id)).map((row) => ({
			...row,
			realizedNative: realized.get(row.id)?.native ?? null,
			realizedCad: realized.get(row.id)?.cad ?? null
		}));
		return {
			...picker,
			transactions,
			accounts: await investmentAccountQueries.listByUserId(user.id),
			securities: await securityQueries.list(),
			usdCadRates: priceQueries.fxRates('USD')
		};
	} catch (error) {
		logger.error('Failed to load transactions:', error, { userId: user.id });
		return {
			...picker,
			transactions: [],
			accounts: [],
			securities: [],
			usdCadRates: [],
			loadError: 'Failed to load your transactions. Please try refreshing the page.'
		};
	}
};

export const actions: Actions = {
	...securityPickerActions,
	createTransaction: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(createTransactionSchema));
		if (!form.valid) return invalidForm(form);

		return handleTransactionWrite(
			form,
			user.id,
			{ kind: 'create', values: form.data },
			{
				loggerContext: 'Failed to create transaction',
				fallbackMessage: 'Could not save that transaction. Please try again.',
				successMessage: `${TRANSACTION_TYPE_LABELS[form.data.type]} saved.`,
				logFields: { userId: user.id }
			}
		);
	}),
	updateTransaction: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(updateTransactionSchema));
		if (!form.valid) return invalidForm(form);

		const { id, ...values } = form.data;
		return handleTransactionWrite(
			form,
			user.id,
			{ kind: 'update', id, values },
			{
				loggerContext: 'Failed to update transaction',
				fallbackMessage: 'Could not save that transaction. Please try again.',
				successMessage: `${TRANSACTION_TYPE_LABELS[form.data.type]} saved.`,
				logFields: { userId: user.id, transactionId: id }
			}
		);
	}),
	createDividend: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(createDividendSchema));
		if (!form.valid) return invalidForm(form);

		return handleTransactionWrite(
			form,
			user.id,
			{ kind: 'create', values: { ...form.data, type: 'dividend' } },
			{
				loggerContext: 'Failed to create dividend',
				fallbackMessage: 'Could not save that dividend. Please try again.',
				successMessage: 'Dividend saved.',
				logFields: { userId: user.id }
			}
		);
	}),
	updateDividend: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(updateDividendSchema));
		if (!form.valid) return invalidForm(form);

		const { id, ...values } = form.data;
		return handleTransactionWrite(
			form,
			user.id,
			{ kind: 'update', id, values: { ...values, type: 'dividend' } },
			{
				loggerContext: 'Failed to update dividend',
				fallbackMessage: 'Could not save that dividend. Please try again.',
				successMessage: 'Dividend saved.',
				logFields: { userId: user.id, transactionId: id }
			}
		);
	}),
	deleteTransaction: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(deleteTransactionSchema));
		if (!form.valid) return invalidForm(form);

		return handleTransactionWrite(
			form,
			user.id,
			{ kind: 'delete', id: form.data.id },
			{
				loggerContext: 'Failed to delete transaction',
				fallbackMessage: 'Could not delete that transaction. Please try again.',
				successMessage: 'Transaction deleted.',
				logFields: { userId: user.id, transactionId: form.data.id }
			}
		);
	})
};
