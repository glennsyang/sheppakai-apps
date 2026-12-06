import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { splitIdSchema } from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { handleSplitWrite } from '#lib/server/actions/guarded-write.js';
import { alertsFiredAtLatestRun } from '#lib/server/alerts.js';
import { alertQueries, dailyUpdateRunQueries, splitQueries } from '#lib/server/db/queries/index.js';
import { dividendsForUser } from '#lib/server/dividends.js';
import { valuationForUser, valueHistoryForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { Actions, PageServerLoad } from './$types';

/**
 * The last Daily update, for the footer: `null` before the first run, `undefined` if it can't be
 * read (the footer is then left out rather than claim no update has run).
 */
function lastRun() {
	try {
		return dailyUpdateRunQueries.latest() ?? null;
	} catch (error) {
		logger.error('Failed to load the last daily update:', error);
		return undefined;
	}
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const lastDailyUpdate = lastRun();
	try {
		const today = todayInAppTimeZone();
		return {
			lastDailyUpdate,
			today,
			valuation: await valuationForUser(user.id, today),
			valueHistory: valueHistoryForUser(user.id, today),
			dividends: dividendsForUser(user.id, today),
			pendingSplits: splitQueries.pending(),
			firedAlerts: alertsFiredAtLatestRun(user.id),
			// Securities with an armed Alert: the Holdings table's bell.
			armedSecurityIds: [...alertQueries.armedSecurityIds()]
		};
	} catch (error) {
		logger.error('Failed to load dashboard:', error, { userId: user.id });
		return {
			lastDailyUpdate,
			valuation: null,
			valueHistory: null,
			dividends: null,
			pendingSplits: [],
			firedAlerts: [],
			armedSecurityIds: [],
			loadError: 'Failed to load your holdings and dividends. Please try refreshing the page.'
		};
	}
};

export const actions: Actions = {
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
