import { createSplitSchema } from '#lib/formSchemas/index.js';
import { splitRecord } from '#lib/server/api/records.js';
import { apiUpdateSplit } from '#lib/server/api/schemas/writes.js';
import { validated } from '#lib/server/api/validate.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';
import { writeSplit } from '#lib/server/splits.js';
import { refuse } from '#lib/server/write-result.js';

import type { RequestHandler } from './$types';

// Editing a provider Split answers the user's own Split that replaces it, with a new id.
export const PATCH: RequestHandler = writeRoute({
	scope: 'securities:write',
	body: apiUpdateSplit,
	failure: 'Failed to update the split',
	write: ({ userId, id, body }) => {
		const existing = splitRecord(id);
		if (!existing) return accepted(refuse(404, 'That split no longer exists.'));
		const { securityId, exDate, numerator, denominator } = existing;
		const values = validated(createSplitSchema, {
			securityId,
			exDate,
			numerator,
			denominator,
			...body
		});
		return splitRecord(accepted(writeSplit(userId, { kind: 'update', id, values })).id);
	}
});

export const DELETE: RequestHandler = writeRoute({
	scope: 'securities:write',
	failure: 'Failed to delete the split',
	write: ({ userId, id }) => {
		accepted(writeSplit(userId, { kind: 'delete', id }));
		return { id };
	}
});
