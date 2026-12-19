import { readRoute } from '#lib/server/api/read-route.js';
import { getDb } from '#lib/server/db/index.js';
import { securityQueries, splitQueries } from '#lib/server/db/queries/index.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'securities:read',
	failure: 'Failed to load splits',
	notFound: 'Security not found.',
	read: ({ id }) =>
		securityQueries.findById(getDb(), id) ? splitQueries.shownForSecurity(id) : undefined
});
