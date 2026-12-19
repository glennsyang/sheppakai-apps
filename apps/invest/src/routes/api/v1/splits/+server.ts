import { splitRecord } from '#lib/server/api/records.js';
import { apiCreateSplit } from '#lib/server/api/schemas/writes.js';
import { writeRoute } from '#lib/server/api/write-route.js';
import { writeSplit } from '#lib/server/splits.js';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = writeRoute({
	scope: 'securities:write',
	body: apiCreateSplit,
	status: 201,
	failure: 'Failed to add the split',
	write: ({ userId, body }) => writeSplit(userId, { kind: 'create', values: body }),
	record: (_userId, { id }) => splitRecord(id)
});
