import { readRoute } from '#lib/server/api/read-route.js';
import { valuationForUser } from '#lib/server/holdings/index.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'portfolio:read',
	failure: 'Failed to load holdings',
	read: async ({ userId }) => {
		const { rows } = await valuationForUser(userId, todayInAppTimeZone());
		// `today…` is the valuation's name for the glossary's Daily change.
		return rows.map(({ todayNative, todayPctNative, todayCad, todayPctCad, ...row }) => ({
			...row,
			dailyChangeNative: todayNative,
			dailyChangePctNative: todayPctNative,
			dailyChangeCad: todayCad,
			dailyChangePctCad: todayPctCad
		}));
	}
});
