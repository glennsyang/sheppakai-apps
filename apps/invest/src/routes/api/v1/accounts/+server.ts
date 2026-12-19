import { readRoute } from '#lib/server/api/read-route.js';
import { accountRecord } from '#lib/server/api/records.js';
import { apiCreateAccount } from '#lib/server/api/schemas/writes.js';
import { writeRoute } from '#lib/server/api/write-route.js';
import { investmentAccountQueries } from '#lib/server/db/queries/index.js';
import { cashByAccountForUser } from '#lib/server/holdings/index.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'accounts:read',
	failure: 'Failed to load accounts',
	read: ({ userId }) => cashByAccountForUser(userId)
});

export const POST: RequestHandler = writeRoute({
	scope: 'accounts:write',
	body: apiCreateAccount,
	status: 201,
	failure: 'Failed to create the account',
	write: async ({ userId, body }) => ({
		ok: true,
		id: await investmentAccountQueries.create(userId, body)
	}),
	record: (userId, { id }) => accountRecord(userId, id)
});
