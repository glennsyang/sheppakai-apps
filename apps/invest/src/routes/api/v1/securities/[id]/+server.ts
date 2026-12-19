import { readRoute } from '#lib/server/api/read-route.js';
import { getDb } from '#lib/server/db/index.js';
import { securityQueries } from '#lib/server/db/queries/index.js';
import { closesForSecurity, latestCloseOf } from '#lib/server/security-page.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'securities:read',
	failure: 'Failed to load the security',
	notFound: 'Security not found.',
	read: ({ id }) => {
		const security = securityQueries.findById(getDb(), id);
		if (!security) return undefined;
		return {
			...security,
			latestClose: latestCloseOf(closesForSecurity(id, todayInAppTimeZone()))
		};
	}
});
