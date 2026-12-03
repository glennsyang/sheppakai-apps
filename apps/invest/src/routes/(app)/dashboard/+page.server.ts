import { getUser } from '#lib/server/actions/auth-guard.js';
import { dividendsForUser } from '#lib/server/dividends.js';
import { holdingsForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { PageServerLoad } from './$types';

// A basic Holdings table until the dashboard valuation ticket adds prices and returns.

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	try {
		return {
			holdings: await holdingsForUser(user.id),
			dividends: dividendsForUser(user.id, todayInAppTimeZone())
		};
	} catch (error) {
		logger.error('Failed to load dashboard:', error, { userId: user.id });
		return {
			holdings: [],
			dividends: null,
			loadError: 'Failed to load your holdings and dividends. Please try refreshing the page.'
		};
	}
};
