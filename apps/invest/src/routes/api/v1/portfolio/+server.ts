import { readRoute } from '#lib/server/api/read-route.js';
import { cashTotalForUser, valuationForUser } from '#lib/server/holdings/index.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'portfolio:read',
	failure: 'Failed to load the portfolio',
	read: async ({ userId }) => {
		const valuation = await valuationForUser(userId, todayInAppTimeZone());
		// `today…` is the valuation's name for the glossary's Daily change.
		const { todayCad, todayPct, ...portfolio } = valuation.portfolio;
		return {
			...portfolio,
			dailyChangeCad: todayCad,
			dailyChangePct: todayPct,
			realizedCadThisYear: valuation.realizedCadThisYear,
			cash: cashTotalForUser(userId),
			accounts: valuation.accounts
		};
	}
});
