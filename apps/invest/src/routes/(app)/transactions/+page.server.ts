import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import {
	createDividendSchema,
	createTransactionSchema,
	deleteTransactionSchema,
	updateCashTransactionSchema,
	updateDividendSchema,
	updateTransactionSchema
} from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { handleTransactionWrite } from '#lib/server/actions/guarded-write.js';
import { loadSecurityPicker, securityPickerActions } from '#lib/server/actions/security-picker.js';
import {
	investmentAccountQueries,
	securityQueries,
	priceQueries,
	transactionQueries
} from '#lib/server/db/queries/index.js';
import { cashCorrectionTargetsForUser, realizedGainsForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { CASH_SAVED_MESSAGES, TRANSACTION_TYPE_LABELS } from '#lib/transactions.js';

import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const picker = await loadSecurityPicker();

	try {
		const realized = realizedGainsForUser(user.id);
		const cashTo = cashCorrectionTargetsForUser(user.id);
		const transactions = (await transactionQueries.listByUserId(user.id)).map((row) => ({
			...row,
			realizedNative: realized.get(row.id)?.native ?? null,
			realizedCad: realized.get(row.id)?.cad ?? null,
			// The Cash a Cash correction set; it stores only the difference.
			cashTo: cashTo.get(row.id) ?? null
		}));
		return {
			...picker,
			transactions,
			accounts: investmentAccountQueries.listByUserId(user.id),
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
	/** Edits a Deposit, Withdrawal or Cash correction (created from the Accounts page). */
	updateCashTransaction: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(updateCashTransactionSchema));
		if (!form.valid) return invalidForm(form);

		const { id, ...values } = form.data;
		return handleTransactionWrite(
			form,
			user.id,
			{ kind: 'update', id, values },
			{
				loggerContext: 'Failed to update cash transaction',
				fallbackMessage: 'Could not save that. Please try again.',
				successMessage: CASH_SAVED_MESSAGES[form.data.type],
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
