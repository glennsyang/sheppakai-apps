import { getUser } from '#lib/server/actions/auth-guard.js';
import { dailyUpdateRunQueries } from '#lib/server/db/queries/index.js';
import { dividendsForUser } from '#lib/server/dividends.js';
import { valuationForUser, valueHistoryForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { PageServerLoad } from './$types';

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
			dividends: dividendsForUser(user.id, today)
		};
	} catch (error) {
		logger.error('Failed to load dashboard:', error, { userId: user.id });
		return {
			lastDailyUpdate,
			valuation: null,
			valueHistory: null,
			dividends: null,
			loadError: 'Failed to load your holdings and dividends. Please try refreshing the page.'
		};
	}
};
