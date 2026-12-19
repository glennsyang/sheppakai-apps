import { readRoute } from '#lib/server/api/read-route.js';
import { apiSeriesQuery, inSeriesRange } from '#lib/server/api/schemas/queries.js';
import { getDb } from '#lib/server/db/index.js';
import { securityQueries } from '#lib/server/db/queries/index.js';
import { closesForSecurity } from '#lib/server/security-page.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'securities:read',
	query: apiSeriesQuery,
	failure: 'Failed to load closes',
	notFound: 'Security not found.',
	read: ({ id, query }) => {
		if (!securityQueries.findById(getDb(), id)) return undefined;
		const today = todayInAppTimeZone();
		return inSeriesRange(closesForSecurity(id, today), query, today).map((row) => ({
			date: row.date,
			close: row.close,
			adjustedClose: row.adjusted.toString()
		}));
	}
});
