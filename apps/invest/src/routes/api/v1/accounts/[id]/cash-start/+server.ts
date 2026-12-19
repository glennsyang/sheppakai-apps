import { setCashStart } from '#lib/server/accounts.js';
import { accountRecord } from '#lib/server/api/records.js';
import { apiCashStart } from '#lib/server/api/schemas/writes.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';

import type { RequestHandler } from './$types';

export const PUT: RequestHandler = writeRoute({
	scope: 'accounts:write',
	body: apiCashStart,
	failure: 'Failed to set the cash start',
	write: async ({ userId, id, body }) => {
		accepted(await setCashStart(userId, id, body));
		return accountRecord(userId, id);
	}
});

export const DELETE: RequestHandler = writeRoute({
	scope: 'accounts:write',
	failure: 'Failed to clear the cash start',
	write: async ({ userId, id }) => {
		accepted(await setCashStart(userId, id, null));
		return accountRecord(userId, id);
	}
});
