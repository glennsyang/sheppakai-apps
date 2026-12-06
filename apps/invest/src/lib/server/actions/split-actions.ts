import { type SuperValidated, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { createSplitSchema, splitIdSchema, updateSplitSchema } from '#lib/formSchemas/index.js';

import type { SplitChange } from '../splits';
import { requireAuth } from './auth-guard';
import { invalidForm } from './form-responses';
import { handleSplitWrite } from './guarded-write';

// The Split form actions, shared by every page that changes Splits: the Securities page and the
// Security page edit them; the dashboard and the Security page accept or dismiss Pending splits.

const FAILED: Record<SplitChange['kind'], string> = {
	create: 'Could not save that split. Please try again.',
	update: 'Could not save that split. Please try again.',
	delete: 'Could not delete that split. Please try again.',
	accept: 'Could not accept that split. Please try again.',
	dismiss: 'Could not dismiss that split. Please try again.'
};

/** A form action: validates the request, then makes `toChange`'s Split change through `writeSplit`. */
function splitAction<T extends Record<string, unknown>>(
	validate: (request: Request) => Promise<SuperValidated<T>>,
	toChange: (data: T) => SplitChange,
	successMessage: string
) {
	return requireAuth(async ({ request }, user) => {
		const form = await validate(request);
		if (!form.valid) return invalidForm(form);

		const change = toChange(form.data);
		return handleSplitWrite(form, user.id, change, {
			loggerContext: `Failed to ${change.kind} split`,
			fallbackMessage: FAILED[change.kind],
			successMessage,
			logFields: { userId: user.id, ...('id' in change ? { splitId: change.id } : {}) }
		});
	});
}

const SPLIT_SAVED = 'Split saved. Holdings are worked out again with it.';
const bySplitId = (request: Request) => superValidate(request, zod4(splitIdSchema));

/** Add a Split the provider missed, and correct or delete a wrong one. */
export const splitEditActions = {
	createSplit: splitAction(
		(request) => superValidate(request, zod4(createSplitSchema)),
		(values) => ({ kind: 'create', values }),
		SPLIT_SAVED
	),
	updateSplit: splitAction(
		(request) => superValidate(request, zod4(updateSplitSchema)),
		({ id, ...values }) => ({ kind: 'update', id, values }),
		SPLIT_SAVED
	),
	deleteSplit: splitAction(
		bySplitId,
		({ id }) => ({ kind: 'delete', id }),
		'Split deleted. Holdings are worked out again without it.'
	)
};

/** Accept or dismiss a Pending split. */
export const splitReviewActions = {
	/** Accepts a Pending split: it applies to every Holding of its Security from its ex-date. */
	acceptSplit: splitAction(
		bySplitId,
		({ id }) => ({ kind: 'accept', id }),
		'Split accepted. Holdings are worked out again with it.'
	),
	/** Dismisses a Pending split: it never applies, and the Daily update won't bring it back. */
	dismissSplit: splitAction(bySplitId, ({ id }) => ({ kind: 'dismiss', id }), 'Split dismissed.')
};
