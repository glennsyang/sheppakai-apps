import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { createSplitSchema, splitIdSchema, updateSplitSchema } from '#lib/formSchemas/index.js';

import { requireAuth } from './auth-guard';
import { invalidForm } from './form-responses';
import { handleSplitWrite } from './guarded-write';

// The Split form actions, shared by every page that changes Splits: the Securities page and the
// Security page edit them; the dashboard and the Security page accept or dismiss Pending splits.

const SPLIT_SAVED = 'Split saved. Holdings are worked out again with it.';

/** Add a Split the provider missed, and correct or delete a wrong one. */
export const splitEditActions = {
	createSplit: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(createSplitSchema));
		if (!form.valid) return invalidForm(form);

		return handleSplitWrite(
			form,
			user.id,
			{ kind: 'create', values: form.data },
			{
				loggerContext: 'Failed to create split',
				fallbackMessage: 'Could not save that split. Please try again.',
				successMessage: SPLIT_SAVED,
				logFields: { userId: user.id }
			}
		);
	}),
	updateSplit: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(updateSplitSchema));
		if (!form.valid) return invalidForm(form);

		const { id, ...values } = form.data;
		return handleSplitWrite(
			form,
			user.id,
			{ kind: 'update', id, values },
			{
				loggerContext: 'Failed to update split',
				fallbackMessage: 'Could not save that split. Please try again.',
				successMessage: SPLIT_SAVED,
				logFields: { userId: user.id, splitId: id }
			}
		);
	}),
	deleteSplit: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(splitIdSchema));
		if (!form.valid) return invalidForm(form);

		return handleSplitWrite(
			form,
			user.id,
			{ kind: 'delete', id: form.data.id },
			{
				loggerContext: 'Failed to delete split',
				fallbackMessage: 'Could not delete that split. Please try again.',
				successMessage: 'Split deleted. Holdings are worked out again without it.',
				logFields: { userId: user.id, splitId: form.data.id }
			}
		);
	})
};

/** Accept or dismiss a Pending split. */
export const splitReviewActions = {
	/** Accepts a Pending split: it applies to every Holding of its Security from its ex-date. */
	acceptSplit: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(splitIdSchema));
		if (!form.valid) return invalidForm(form);

		return handleSplitWrite(
			form,
			user.id,
			{ kind: 'accept', id: form.data.id },
			{
				loggerContext: 'Failed to accept split',
				fallbackMessage: 'Could not accept that split. Please try again.',
				successMessage: 'Split accepted. Holdings are worked out again with it.',
				logFields: { userId: user.id, splitId: form.data.id }
			}
		);
	}),
	/** Dismisses a Pending split: it never applies, and the Daily update won't bring it back. */
	dismissSplit: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(splitIdSchema));
		if (!form.valid) return invalidForm(form);

		return handleSplitWrite(
			form,
			user.id,
			{ kind: 'dismiss', id: form.data.id },
			{
				loggerContext: 'Failed to dismiss split',
				fallbackMessage: 'Could not dismiss that split. Please try again.',
				successMessage: 'Split dismissed.',
				logFields: { userId: user.id, splitId: form.data.id }
			}
		);
	})
};
