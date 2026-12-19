import { readRoute } from '#lib/server/api/read-route.js';
import { watchlistForUser } from '#lib/server/watchlist.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'watchlist:read',
	failure: 'Failed to load the watchlist',
	read: ({ userId }) => watchlistForUser(userId, todayInAppTimeZone())
});
