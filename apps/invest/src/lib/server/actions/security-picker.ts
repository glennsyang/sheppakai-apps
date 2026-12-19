import { fail, isRedirect } from '@sveltejs/kit';
import { message, setMessage, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { pickSecuritySchema, searchSecuritiesSchema } from '#lib/formSchemas/index.js';
import { requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { logger } from '#lib/server/logger.js';
import { addSecurity, marketDataCallsLeft, searchSecurities } from '#lib/server/securities.js';

// The server half of the shared security picker (`#lib/components/SecurityPicker.svelte`). A page
// that shows the picker spreads `securityPickerActions` into its actions and
// `await loadSecurityPicker()` into its load.

/** What the picker needs from a page's load. Never throws. */
export async function loadSecurityPicker() {
	const searchForm = await superValidate(zod4(searchSecuritiesSchema), { id: 'searchSecurities' });
	return { searchForm, callsLeft: await marketDataCallsLeft() };
}

export const securityPickerActions = {
	/**
	 * Searches the Market data provider: the one provider call a page makes (CLAUDE.md).
	 * Deliberately answers more than `{ form }` (ERROR_HANDLING_POLICY's contract): the results,
	 * and on every outcome `callsLeft`, which the picker shows without reloading the page.
	 */
	searchSecurities: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(searchSecuritiesSchema), {
			id: 'searchSecurities'
		});
		if (!form.valid) return invalidForm(form);

		const search = await searchSecurities(user.id, form.data.query);
		const { callsLeft } = search;
		if (search.ok) return { form, results: search.results, callsLeft };
		setMessage(form, { type: 'error', text: search.text });
		return fail(search.status, { form, callsLeft });
	}),

	/**
	 * Creates the picked Security, or finds it if `{ticker, market}` is already stored, and
	 * answers it so the page's own form can use its id.
	 */
	pickSecurity: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(pickSecuritySchema));
		if (!form.valid) return invalidForm(form);

		const label = `${form.data.ticker} (${form.data.market})`;
		try {
			const { security, created } = await addSecurity(form.data);
			setMessage(form, {
				type: 'success',
				text: created ? `${label} added.` : `${label} is already in your securities.`
			});
			return { form, security };
		} catch (error) {
			if (isRedirect(error)) throw error;
			logger.error('Failed to add picked security', error, { userId: user.id, label });
			return message(
				form,
				{ type: 'error', text: `Could not add ${label}. Please try again.` },
				{ status: 500 }
			);
		}
	})
};
