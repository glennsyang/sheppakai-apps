import { alertsForUser } from '#lib/server/alerts.js';
import { readRoute } from '#lib/server/api/read-route.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'alerts:read',
	failure: 'Failed to load alerts',
	read: ({ userId }) => alertsForUser(userId, todayInAppTimeZone())
});
