import { getUser } from '#lib/server/actions/auth-guard.js';
import { dailyUpdateRunQueries } from '#lib/server/db/queries/index.js';
import { dividendsForUser } from '#lib/server/dividends.js';
import { holdingsForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { PageServerLoad } from './$types';

// A basic Holdings table until the dashboard valuation ticket adds prices and returns.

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
		return {
			lastDailyUpdate,
			holdings: await holdingsForUser(user.id),
			dividends: dividendsForUser(user.id, todayInAppTimeZone())
		};
	} catch (error) {
		logger.error('Failed to load dashboard:', error, { userId: user.id });
		return {
			lastDailyUpdate,
			holdings: [],
			dividends: null,
			loadError: 'Failed to load your holdings and dividends. Please try refreshing the page.'
		};
	}
};
