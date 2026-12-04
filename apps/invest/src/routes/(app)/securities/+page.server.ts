import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { createSplitSchema, splitIdSchema, updateSplitSchema } from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { handleGuardedWrite } from '#lib/server/actions/guarded-write.js';
import { loadSecurityPicker, securityPickerActions } from '#lib/server/actions/security-picker.js';
import { securityQueries, splitQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';
import { writeSplit } from '#lib/server/splits.js';

import type { Actions, PageServerLoad } from './$types';

// Every Security picked so far, with the shared picker to add more, and their Splits: the user
// adds one the provider missed, and corrects or deletes a wrong one.

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const picker = await loadSecurityPicker();

	try {
		return {
			...picker,
			securities: await securityQueries.list(),
			splits: splitQueries.forSecurities()
		};
	} catch (error) {
		logger.error('Failed to load securities:', error, { userId: user.id });
		return {
			...picker,
			securities: [],
			splits: [],
			loadError: 'Failed to load your securities. Please try refreshing the page.'
		};
	}
};

export const actions: Actions = {
	...securityPickerActions,
	createSplit: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(createSplitSchema));
		if (!form.valid) return invalidForm(form);

		return handleGuardedWrite(
			form,
			() => writeSplit(user.id, { kind: 'create', values: form.data }),
			{
				loggerContext: 'Failed to create split',
				fallbackMessage: 'Could not save that split. Please try again.',
				successMessage: 'Split saved. Holdings are worked out again with it.',
				logFields: { userId: user.id }
			}
		);
	}),
	updateSplit: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(updateSplitSchema));
		if (!form.valid) return invalidForm(form);

		const { id, ...values } = form.data;
		return handleGuardedWrite(form, () => writeSplit(user.id, { kind: 'update', id, values }), {
			loggerContext: 'Failed to update split',
			fallbackMessage: 'Could not save that split. Please try again.',
			successMessage: 'Split saved. Holdings are worked out again with it.',
			logFields: { userId: user.id, splitId: id }
		});
	}),
	deleteSplit: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(splitIdSchema));
		if (!form.valid) return invalidForm(form);

		return handleGuardedWrite(
			form,
			() => writeSplit(user.id, { kind: 'delete', id: form.data.id }),
			{
				loggerContext: 'Failed to delete split',
				fallbackMessage: 'Could not delete that split. Please try again.',
				successMessage: 'Split deleted. Holdings are worked out again without it.',
				logFields: { userId: user.id, splitId: form.data.id }
			}
		);
	})
};
