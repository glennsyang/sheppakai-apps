import { readRoute } from '#lib/server/api/read-route.js';
import { apiSeriesQuery, inSeriesRange } from '#lib/server/api/schemas/queries.js';
import { valueHistoryForUser } from '#lib/server/holdings/index.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';
import { rangeStart } from '#lib/value-chart.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'portfolio:read',
	query: apiSeriesQuery,
	failure: 'Failed to load the value history',
	read: ({ userId, query }) => {
		const today = todayInAppTimeZone();
		const history = valueHistoryForUser(userId, today);
		// Daily points only go back a year; before that there is one a week.
		const yearAgo = rangeStart('1Y', today) ?? '';
		const points = [...history.weekly.filter((p) => p.date < yearAgo), ...history.daily];
		return {
			points: inSeriesRange(points, query, today).map((p) => ({
				date: p.date,
				valueCad: p.value.toFixed(2),
				costCad: p.cost.toFixed(2),
				partial: p.partial ?? false
			})),
			earlierHistoryNotCharted: history.earlierHistoryNotCharted
		};
	}
});
