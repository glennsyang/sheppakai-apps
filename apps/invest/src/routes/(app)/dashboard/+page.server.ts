import { message, superValidate, type SuperValidated } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { ANALYZE_FAILED, DAILY_AI_ANALYSIS_LIMIT, type LatestStance } from '#lib/ai-analysis.js';
import {
	analyzeSchema,
	createWatchSchema,
	updateWatchSchema,
	watchIdSchema
} from '#lib/formSchemas/index.js';
import { handleAlertingWrite } from '#lib/server/actions/alerting-write.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { loadSecurityPicker, securityPickerActions } from '#lib/server/actions/security-picker.js';
import { splitReviewActions } from '#lib/server/actions/split-actions.js';
import { currentAnalyst, latestStances, runAiAnalysis } from '#lib/server/ai-analysis/index.js';
import { alertsFiredAtLatestRun } from '#lib/server/alerts.js';
import { aiAnalysisProvider, maxTrackedSecurities } from '#lib/server/app-settings.js';
import { loadCouldBuy, NO_COULD_BUY } from '#lib/server/could-buy.js';
import { alertQueries, securityQueries, splitQueries } from '#lib/server/db/queries/index.js';
import { dividendsForUser } from '#lib/server/dividends.js';
import {
	cashTotalForUser,
	valuationForUser,
	valueHistoryForUser
} from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { type WatchChange, watchlistForUser, writeWatch } from '#lib/server/watchlist.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { Actions, PageServerLoad } from './$types';

/** The Watchlist tab's rows, each with the shares the chosen Account's Cash buys (`couldBuy`). */
function watchlistWithCouldBuy(userId: string, today: string, url: URL) {
	const { couldBuy, sharesFor } = loadCouldBuy(userId, url);
	const watchlist = watchlistForUser(userId, today).map((entry) => ({
		...entry,
		couldBuy: sharesFor(entry.latestClose?.close ?? null, entry.currency)
	}));
	return { watchlist, couldBuy };
}

/**
 * The Watchlist tab's data, loaded apart from the holdings so one failing never hides the other.
 * `armedSecurityIds` (the bells on Holdings and Watchlist rows) comes with it, and What could I
 * buy for the Account picked in `url`.
 */
async function loadWatchlist(userId: string, today: string, url: URL) {
	try {
		return {
			...watchlistWithCouldBuy(userId, today, url),
			// The Watchlist dialog's choices, besides searching.
			securities: await securityQueries.list(),
			armedSecurityIds: [...alertQueries.armedSecurityIds()],
			aiAnalysisOn: aiAnalysisProvider() !== 'off',
			stances: latestStances(userId)
		};
	} catch (error) {
		logger.error('Failed to load the watchlist:', error, { userId });
		return {
			watchlist: [] as ReturnType<typeof watchlistWithCouldBuy>['watchlist'],
			couldBuy: NO_COULD_BUY,
			securities: [],
			armedSecurityIds: [] as string[],
			aiAnalysisOn: false,
			stances: {} as Record<string, LatestStance>,
			watchlistError: 'Failed to load your watchlist. Please try refreshing the page.'
		};
	}
}

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = getUser(locals);
	const today = todayInAppTimeZone();
	const picker = await loadSecurityPicker();
	const watchForm = await superValidate(zod4(createWatchSchema), { id: 'addWatch' });
	const watch = await loadWatchlist(user.id, today, url);
	try {
		return {
			...picker,
			...watch,
			watchForm,
			today,
			valuation: await valuationForUser(user.id, today),
			cash: cashTotalForUser(user.id),
			valueHistory: valueHistoryForUser(user.id, today),
			dividends: dividendsForUser(user.id, today),
			pendingSplits: splitQueries.pending(),
			firedAlerts: alertsFiredAtLatestRun(user.id)
		};
	} catch (error) {
		logger.error('Failed to load dashboard:', error, { userId: user.id });
		return {
			...picker,
			...watch,
			watchForm,
			today,
			valuation: null,
			cash: null,
			valueHistory: null,
			dividends: null,
			pendingSplits: [],
			firedAlerts: [],
			loadError: 'Failed to load your holdings and dividends. Please try refreshing the page.'
		};
	}
};

const WATCH_FAILED: Record<WatchChange['kind'], string> = {
	create: 'Could not add that to your watchlist. Please try again.',
	update: 'Could not save that watchlist entry. Please try again.',
	delete: 'Could not remove that watchlist entry. Please try again.'
};

/** `writeWatch` for the form, answered by `handleAlertingWrite`. */
function handleWatchWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	userId: string,
	change: WatchChange,
	success: string
) {
	return handleAlertingWrite(
		form,
		() =>
			writeWatch(userId, change, {
				maxTracked: maxTrackedSecurities(),
				today: todayInAppTimeZone()
			}),
		{
			success,
			failure: WATCH_FAILED[change.kind],
			logContext: `Failed to ${change.kind} watchlist entry`,
			logFields: { userId }
		}
	);
}

const ANALYZE_REFUSED = {
	notFound: { status: 404, text: 'That watchlist entry no longer exists. Refresh the page.' },
	off: { status: 409, text: 'AI analysis is turned off.' },
	limitReached: {
		status: 429,
		text: `You've reached today's limit of ${DAILY_AI_ANALYSIS_LIMIT} AI analyses. Try again tomorrow.`
	},
	failed: { status: 500, text: ANALYZE_FAILED }
} as const;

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
	/**
	 * Runs an AI analysis of a Watchlist entry, or shows today's again. Deliberately answers more than `{ form }`
	 * (ERROR_HANDLING_POLICY's contract): the AI analysis, which the dialog shows without
	 * reloading the page.
	 */
	analyze: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(analyzeSchema));
		if (!form.valid) return invalidForm(form);

		const run = await runAiAnalysis(user.id, form.data.id, {
			analyst: currentAnalyst(),
			today: todayInAppTimeZone(),
			runAgain: form.data.runAgain
		});
		if (run.status === 'ok') {
			return {
				...message(form, { type: 'success', text: 'AI analysis ready.' }),
				analysis: run.analysis
			};
		}
		const { status, text } = ANALYZE_REFUSED[run.status];
		return message(form, { type: 'error', text }, { status });
	}),
	...splitReviewActions
};
