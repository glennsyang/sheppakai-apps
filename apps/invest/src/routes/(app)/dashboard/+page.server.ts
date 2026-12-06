import { MAX_TRACKED_SECURITIES } from '$app/env/private';
import { isRedirect } from '@sveltejs/kit';
import { message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { formatMoney } from '#lib/decimal.js';
import {
	createWatchSchema,
	splitIdSchema,
	updateWatchSchema,
	watchIdSchema
} from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { handleSplitWrite } from '#lib/server/actions/guarded-write.js';
import { loadSecurityPicker, securityPickerActions } from '#lib/server/actions/security-picker.js';
import { alertsFiredAtLatestRun } from '#lib/server/alerts.js';
import {
	alertQueries,
	dailyUpdateRunQueries,
	securityQueries,
	splitQueries
} from '#lib/server/db/queries/index.js';
import { dividendsForUser } from '#lib/server/dividends.js';
import { valuationForUser, valueHistoryForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { type WatchChange, watchlistForUser, writeWatch } from '#lib/server/watchlist.js';
import { formatLocalTimestamp, todayInAppTimeZone } from '#lib/utils/dates.js';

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
	const picker = await loadSecurityPicker();
	const watchForm = await superValidate(zod4(createWatchSchema), { id: 'addWatch' });
	try {
		const today = todayInAppTimeZone();
		return {
			...picker,
			watchForm,
			lastDailyUpdate,
			today,
			valuation: await valuationForUser(user.id, today),
			valueHistory: valueHistoryForUser(user.id, today),
			dividends: dividendsForUser(user.id, today),
			pendingSplits: splitQueries.pending(),
			firedAlerts: alertsFiredAtLatestRun(user.id),
			// Securities with an armed Alert: the Holdings table's bell.
			armedSecurityIds: [...alertQueries.armedSecurityIds()],
			watchlist: watchlistForUser(user.id, today),
			// The Watchlist dialog's choices, besides searching.
			securities: await securityQueries.list()
		};
	} catch (error) {
		logger.error('Failed to load dashboard:', error, { userId: user.id });
		return {
			...picker,
			watchForm,
			lastDailyUpdate,
			valuation: null,
			valueHistory: null,
			dividends: null,
			pendingSplits: [],
			firedAlerts: [],
			armedSecurityIds: [] as string[],
			watchlist: [] as ReturnType<typeof watchlistForUser>,
			securities: [],
			loadError: 'Failed to load your holdings and dividends. Please try refreshing the page.'
		};
	}
};

const WATCH_FAILED: Record<WatchChange['kind'], string> = {
	create: 'Could not add that to your watchlist. Please try again.',
	update: 'Could not save that watchlist entry. Please try again.',
	delete: 'Could not remove that watchlist entry. Please try again.'
};

/**
 * Runs `writeWatch` for the form. A refusal answers its status and reason; an "also alert me"
 * Alert the newest close already meets saves with a warning, since it fires at the next Daily
 * update.
 */
async function handleWatchWrite<T extends Record<string, unknown>>(
	form: Awaited<ReturnType<typeof superValidate<T>>>,
	userId: string,
	change: WatchChange,
	success: string
) {
	try {
		const result = writeWatch(userId, change, {
			maxTracked: MAX_TRACKED_SECURITIES,
			today: todayInAppTimeZone()
		});
		if (!result.ok) {
			return message(form, { type: 'error', text: result.text }, { status: result.status });
		}
		if (result.met) {
			return message(form, {
				type: 'warning',
				text:
					`${success} Its alert is already met: the close on ` +
					`${formatLocalTimestamp(result.met.date)} was $${formatMoney(result.met.close)}, ` +
					'so it fires at the next daily update.'
			});
		}
		return message(form, { type: 'success', text: success });
	} catch (error) {
		if (isRedirect(error)) throw error;
		logger.error(`Failed to ${change.kind} watchlist entry`, error, { userId });
		return message(form, { type: 'error', text: WATCH_FAILED[change.kind] }, { status: 500 });
	}
}

export const actions: Actions = {
	...securityPickerActions,
	/** Adds a Security to the Watchlist; with "also alert me", arms its at-or-below Alert too. */
	addWatch: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(createWatchSchema), { id: 'addWatch' });
		if (!form.valid) return invalidForm(form);

		const success = form.data.alsoAlert
			? 'Added to your watchlist, with an alert at the target price.'
			: 'Added to your watchlist.';
		return handleWatchWrite(form, user.id, { kind: 'create', values: form.data }, success);
	}),
	updateWatch: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(updateWatchSchema));
		if (!form.valid) return invalidForm(form);

		const { id, ...values } = form.data;
		return handleWatchWrite(
			form,
			user.id,
			{ kind: 'update', id, values },
			'Watchlist entry saved.'
		);
	}),
	removeWatch: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(watchIdSchema));
		if (!form.valid) return invalidForm(form);

		return handleWatchWrite(
			form,
			user.id,
			{ kind: 'delete', id: form.data.id },
			'Removed from your watchlist.'
		);
	}),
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
