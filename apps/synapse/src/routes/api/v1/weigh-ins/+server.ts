import { parseJsonBody, parseQuery } from '@sheppakai/shared/api-write';
import { and, desc, eq, gte, lte } from 'drizzle-orm';

import { handleApiWrite } from '#lib/server/api/handle-write.js';
import { requireApiKey } from '#lib/server/api/require-api-key.js';
import { apiError, apiSuccess } from '#lib/server/api/response.js';
import {
	apiCreateWeighInSchema,
	apiWeighInListQuerySchema
} from '#lib/server/api/schemas/weigh-ins.js';
import { getDb } from '#lib/server/db/index.js';
import { goalWeights, weightEntries } from '#lib/server/db/schema/index.js';
import { createWeighInFromApi } from '#lib/server/db/writes/weigh-ins.js';
import { logger } from '#lib/server/logger.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, url }) => {
	const auth = await requireApiKey(request, 'weigh-ins:read');
	if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

	const parsed = parseQuery(url, apiWeighInListQuerySchema);
	if (!parsed.ok) return parsed.response;

	const { startDate, endDate, limit } = parsed.data;

	try {
		const db = getDb();
		const conditions = [eq(weightEntries.userId, auth.userId)];
		if (startDate && endDate) {
			conditions.push(gte(weightEntries.date, startDate), lte(weightEntries.date, endDate));
		}

		const [weighIns, goal] = await Promise.all([
			db.query.weightEntries.findMany({
				where: and(...conditions),
				columns: { userId: false },
				orderBy: [desc(weightEntries.date), desc(weightEntries.time)],
				limit
			}),
			db.query.goalWeights.findFirst({
				where: eq(goalWeights.userId, auth.userId),
				columns: { targetWeightLbs: true, setDate: true }
			})
		]);

		return apiSuccess({ weighIns, goalWeight: goal ?? null });
	} catch (error) {
		logger.error('API: failed to list weigh-ins', error);
		return apiError('internal_error', 'Failed to load weigh-ins.', 500);
	}
};

export const POST: RequestHandler = async ({ request, url }) => {
	const auth = await requireApiKey(request, 'weigh-ins:write');
	if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

	const parsed = await parseJsonBody(request, apiCreateWeighInSchema);
	if (!parsed.ok) return parsed.response;

	return handleApiWrite(
		{
			apiKeyId: auth.apiKeyId,
			userId: auth.userId,
			method: 'POST',
			path: url.pathname,
			action: 'weigh-ins:write'
		},
		() => createWeighInFromApi(auth.userId, parsed.data),
		{ successStatus: 201, failureMessage: 'Failed to create weigh-in' }
	);
};
