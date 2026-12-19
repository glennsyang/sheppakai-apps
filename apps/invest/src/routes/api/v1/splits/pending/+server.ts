import { readRoute } from '#lib/server/api/read-route.js';
import { splitQueries } from '#lib/server/db/queries/index.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'securities:read',
	failure: 'Failed to load pending splits',
	read: () => splitQueries.pending()
});
