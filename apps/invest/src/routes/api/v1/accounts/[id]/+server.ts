import { deleteAccount, updateAccount } from '#lib/server/accounts.js';
import { readRoute } from '#lib/server/api/read-route.js';
import { accountRecord } from '#lib/server/api/records.js';
import { apiUpdateAccount } from '#lib/server/api/schemas/writes.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'accounts:read',
	failure: 'Failed to load the account',
	notFound: 'Account not found.',
	read: ({ userId, id }) => accountRecord(userId, id)
});

export const PATCH: RequestHandler = writeRoute({
	scope: 'accounts:write',
	body: apiUpdateAccount,
	failure: 'Failed to update the account',
	write: async ({ userId, id, body }) => {
		accepted(await updateAccount(userId, id, body));
		return accountRecord(userId, id);
	}
});

export const DELETE: RequestHandler = writeRoute({
	scope: 'accounts:write',
	failure: 'Failed to delete the account',
	write: async ({ userId, id }) => {
		accepted(await deleteAccount(userId, id));
		return { id };
	}
});
