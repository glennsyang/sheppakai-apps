import { readRoute } from '#lib/server/api/read-route.js';
import { transactionRecord } from '#lib/server/api/records.js';
import { apiTransactionListQuery } from '#lib/server/api/schemas/queries.js';
import { apiCreateTransaction } from '#lib/server/api/schemas/writes.js';
import { createTransactionFromApi } from '#lib/server/api/transaction-writes.js';
import { writeRoute } from '#lib/server/api/write-route.js';
import { transactionsForUser } from '#lib/server/transactions-list.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'transactions:read',
	query: apiTransactionListQuery,
	failure: 'Failed to load transactions',
	read: ({ userId, query }) => transactionsForUser(userId, query)
});

export const POST: RequestHandler = writeRoute({
	scope: 'transactions:write',
	body: apiCreateTransaction,
	status: 201,
	failure: 'Failed to record the transaction',
	write: ({ userId, body }) => createTransactionFromApi(userId, body),
	record: (userId, { id }) => transactionRecord(userId, id)
});
