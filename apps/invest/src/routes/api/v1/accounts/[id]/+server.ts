import { readRoute } from '#lib/server/api/read-route.js';
import { cashByAccountForUser } from '#lib/server/holdings/index.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'accounts:read',
	failure: 'Failed to load the account',
	notFound: 'Account not found.',
	read: ({ userId, id }) => cashByAccountForUser(userId).find((account) => account.id === id)
});
