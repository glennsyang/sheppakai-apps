import { readRoute } from '#lib/server/api/read-route.js';
import { apiSeriesQuery, inSeriesRange } from '#lib/server/api/schemas/queries.js';
import { priceQueries } from '#lib/server/db/queries/index.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'securities:read',
	query: apiSeriesQuery,
	failure: 'Failed to load FX rates',
	read: ({ query }) => inSeriesRange(priceQueries.fxRates('USD'), query, todayInAppTimeZone())
});
