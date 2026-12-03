import { fail, isRedirect } from '@sveltejs/kit';
import { message, setMessage, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { pickSecuritySchema, searchSecuritiesSchema } from '#lib/formSchemas/index.js';
import type { Security } from '#lib/securities.js';
import { requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { securityQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';
import { backfillNewSecurity } from '#lib/server/market-data/backfill.js';
import { getMarketData } from '#lib/server/market-data/index.js';
import type { MarketDataFailure } from '#lib/server/market-data/types.js';

// The server half of the shared security picker (`#lib/components/SecurityPicker.svelte`). A page
// that shows the picker spreads `securityPickerActions` into its actions and
// `await loadSecurityPicker()` into its load.

const SEARCH_FAILURES: Record<MarketDataFailure, { status: number; text: string }> = {
	rateLimited: {
		status: 429,
		text: "Today's market data call limit is used up. Search works again after midnight UTC."
	},
	authFailed: {
		status: 502,
		text: 'The market data provider refused our API key, so search is off until it is fixed.'
	},
	notSupported: {
		status: 502,
		text: "The market data provider doesn't offer search on this plan."
	},
	unavailable: {
		status: 503,
		text: "The market data provider isn't answering. Try again in a minute."
	}
};

/** Calls left today, or `null` if the counter can't be read (the picker then hides the count). */
async function readCallsLeft(): Promise<number | null> {
	try {
		return await getMarketData().callsLeft();
	} catch (error) {
		logger.error('Failed to read the market data call budget:', error);
		return null;
	}
}

/** Fire-and-forget: a failed backfill must never fail the pick, which has already saved. */
function startBackfill(security: Security) {
	try {
		backfillNewSecurity(security);
	} catch (error) {
		logger.error('Failed to start backfill for picked security', error, {
			securityId: security.id
		});
	}
}

/** What the picker needs from a page's load. Never throws. */
export async function loadSecurityPicker() {
	const searchForm = await superValidate(zod4(searchSecuritiesSchema), { id: 'searchSecurities' });
	return { searchForm, callsLeft: await readCallsLeft() };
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

		const result = await getMarketData().search(form.data.query);
		const callsLeft = await readCallsLeft();
		if (result.kind === 'ok') return { form, results: result.value, callsLeft };

		const failure = SEARCH_FAILURES[result.kind];
		const logFields = { userId: user.id, kind: result.kind, detail: result.detail };
		if (result.kind === 'authFailed') logger.error('Security search failed', undefined, logFields);
		else logger.warn('Security search failed', logFields);
		setMessage(form, { type: 'error', text: failure.text });
		return fail(failure.status, { form, callsLeft });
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
			const { security, created } = await securityQueries.findOrCreate(form.data);
			if (created) startBackfill(security);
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
