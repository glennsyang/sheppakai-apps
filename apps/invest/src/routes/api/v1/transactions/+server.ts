import { readRoute } from '#lib/server/api/read-route.js';
import { apiTransactionListQuery } from '#lib/server/api/schemas/queries.js';
import { transactionsForUser } from '#lib/server/transactions-list.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'transactions:read',
	query: apiTransactionListQuery,
	failure: 'Failed to load transactions',
	read: ({ userId, query }) => transactionsForUser(userId, query)
});
