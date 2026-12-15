import { MAX_TRACKED_SECURITIES } from '$app/env/private';
import { isRedirect } from '@sveltejs/kit';
import { message, superValidate, withFiles } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { importConfirmSchema, importUploadSchema } from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import {
	type ChosenLink,
	confirmImport,
	type ImportPlan,
	previewImport
} from '#lib/server/brokerage-import/index.js';
import { investmentAccountQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';

import type { Actions, PageServerLoad } from './$types';

// Brokerage import (glossary): upload a Wealthsimple activity export, see every row, confirm.
// The file is read in memory and never stored; the confirm step posts its text back.

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	try {
		return { accounts: investmentAccountQueries.listByUserId(user.id) };
	} catch (error) {
		logger.error('Failed to load accounts for import:', error, { userId: user.id });
		return {
			accounts: [],
			loadError: 'Failed to load your accounts. Please try refreshing the page.'
		};
	}
};

/** Only the links the user actually chose. */
const chosenLinks = (links: { externalAccountId: string; accountId: string }[]): ChosenLink[] =>
	links.filter((l) => l.accountId !== '');

const PREVIEW_FAILED = 'Could not read that export. Please try again.';

export const actions: Actions = {
	/** Step one: the uploaded export's preview, and its text for the confirm step. */
	preview: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(importUploadSchema));
		if (!form.valid) return invalidForm(withFiles(form));

		let csv: string;
		let preview: ImportPlan | { error: string };
		try {
			csv = await form.data.file.text();
			preview = previewImport(user.id, csv, []);
		} catch (err) {
			if (isRedirect(err)) throw err;
			logger.error('Failed to preview import', err, { userId: user.id });
			return message(withFiles(form), { type: 'error', text: PREVIEW_FAILED }, { status: 500 });
		}
		if ('error' in preview) {
			return message(withFiles(form), { type: 'error', text: preview.error }, { status: 400 });
		}
		return withFiles({ form, preview, csv });
	}),

	/** The preview again, with the Accounts now chosen for unlinked Wealthsimple accounts. */
	refreshPreview: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(importConfirmSchema));
		if (!form.valid) return invalidForm(form);

		try {
			const preview = previewImport(user.id, form.data.csv, chosenLinks(form.data.links));
			if ('error' in preview) {
				return message(form, { type: 'error', text: preview.error }, { status: 400 });
			}
			return { form, preview };
		} catch (err) {
			if (isRedirect(err)) throw err;
			logger.error('Failed to preview import', err, { userId: user.id });
			return message(form, { type: 'error', text: PREVIEW_FAILED }, { status: 500 });
		}
	}),

	/** Step two: everything new saved together, or nothing. */
	confirm: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(importConfirmSchema));
		if (!form.valid) return invalidForm(form);

		try {
			const result = confirmImport(user.id, form.data.csv, chosenLinks(form.data.links), {
				maxTracked: MAX_TRACKED_SECURITIES
			});
			if (!result.ok) {
				return message(form, { type: 'error', text: result.text }, { status: result.status });
			}
			const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
			return message(form, {
				type: 'success',
				text:
					`Imported: ${plural(result.added, 'row')} added, ` +
					`${result.recorded} already recorded, ${result.skipped} skipped.`
			});
		} catch (err) {
			if (isRedirect(err)) throw err;
			logger.error('Failed to confirm import', err, { userId: user.id });
			return message(
				form,
				{ type: 'error', text: 'Could not save that import. Nothing was saved. Please try again.' },
				{ status: 500 }
			);
		}
	})
};
