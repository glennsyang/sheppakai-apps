import { readRoute } from '#lib/server/api/read-route.js';
import { transactionsForUser } from '#lib/server/transactions-list.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'transactions:read',
	failure: 'Failed to load the transaction',
	notFound: 'Transaction not found.',
	read: async ({ userId, id }) => (await transactionsForUser(userId, { id })).at(0)
});
