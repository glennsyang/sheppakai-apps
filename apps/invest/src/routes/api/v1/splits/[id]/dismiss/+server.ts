import { splitRecord } from '#lib/server/api/records.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';
import { writeSplit } from '#lib/server/splits.js';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = writeRoute({
	scope: 'securities:write',
	failure: 'Failed to dismiss the split',
	write: ({ userId, id }) => splitRecord(accepted(writeSplit(userId, { kind: 'dismiss', id })).id)
});
