import { readRoute } from '#lib/server/api/read-route.js';
import { transactionRecord } from '#lib/server/api/records.js';
import { apiUpdateTransaction } from '#lib/server/api/schemas/writes.js';
import { updateTransactionFromApi } from '#lib/server/api/transaction-writes.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';
import { maxTrackedSecurities } from '#lib/server/app-settings.js';
import { writeTransaction } from '#lib/server/transactions.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'transactions:read',
	failure: 'Failed to load the transaction',
	notFound: 'Transaction not found.',
	read: ({ userId, id }) => transactionRecord(userId, id)
});

export const PATCH: RequestHandler = writeRoute({
	scope: 'transactions:write',
	body: apiUpdateTransaction,
	failure: 'Failed to update the transaction',
	write: ({ userId, id, body }) => {
		accepted(updateTransactionFromApi(userId, id, body));
		return transactionRecord(userId, id);
	}
});

export const DELETE: RequestHandler = writeRoute({
	scope: 'transactions:write',
	failure: 'Failed to delete the transaction',
	write: ({ userId, id }) => {
		accepted(
			writeTransaction(userId, { kind: 'delete', id }, { maxTracked: maxTrackedSecurities() })
		);
		return { id };
	}
});
