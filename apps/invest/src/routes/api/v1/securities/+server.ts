import { readRoute } from '#lib/server/api/read-route.js';
import { apiCreateSecurity } from '#lib/server/api/schemas/writes.js';
import { writeRoute } from '#lib/server/api/write-route.js';
import { securityQueries } from '#lib/server/db/queries/index.js';
import { addSecurity } from '#lib/server/securities.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'securities:read',
	failure: 'Failed to load securities',
	read: () => securityQueries.list()
});

export const POST: RequestHandler = writeRoute({
	scope: 'securities:write',
	body: apiCreateSecurity,
	failure: 'Failed to add the security',
	write: async ({ body }) => {
		const added = await addSecurity(body);
		return { ok: true, id: added.security.id, ...added };
	},
	record: (_userId, { security, created }) => ({ ...security, created })
});
