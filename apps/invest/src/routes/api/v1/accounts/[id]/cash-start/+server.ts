import { setCashStart } from '#lib/server/accounts.js';
import { accountRecord } from '#lib/server/api/records.js';
import { apiCashStart } from '#lib/server/api/schemas/writes.js';
import { writeRoute } from '#lib/server/api/write-route.js';

import type { RequestHandler } from './$types';

export const PUT: RequestHandler = writeRoute({
	scope: 'accounts:write',
	body: apiCashStart,
	failure: 'Failed to set the cash start',
	write: ({ userId, id, body }) => setCashStart(userId, id, body),
	record: (userId, { id }) => accountRecord(userId, id)
});

export const DELETE: RequestHandler = writeRoute({
	scope: 'accounts:write',
	failure: 'Failed to clear the cash start',
	write: ({ userId, id }) => setCashStart(userId, id, null),
	record: (userId, { id }) => accountRecord(userId, id)
});
