import { readRoute } from '#lib/server/api/read-route.js';
import { apiDividendListQuery } from '#lib/server/api/schemas/queries.js';
import { dividendsForUser } from '#lib/server/dividends.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'portfolio:read',
	query: apiDividendListQuery,
	failure: 'Failed to load dividends',
	read: ({ userId, query: { startDate = '', endDate, limit } }) => {
		const { rows, ...totals } = dividendsForUser(userId, todayInAppTimeZone());
		const matching = rows.filter(
			(row) => row.date >= startDate && (endDate === undefined || row.date <= endDate)
		);
		return { dividends: matching.slice(0, limit), ...totals };
	}
});
