import { ApiWriteError } from '@sheppakai/shared/api-write';

import { readRoute } from '#lib/server/api/read-route.js';
import { apiSecuritySearchQuery } from '#lib/server/api/schemas/queries.js';
import { searchSecurities } from '#lib/server/securities.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'securities:search',
	query: apiSecuritySearchQuery,
	failure: 'Failed to search for securities',
	read: async ({ userId, query }) => {
		const search = await searchSecurities(userId, query.q);
		if (!search.ok) {
			const code = search.status === 429 ? 'rate_limited' : 'internal_error';
			throw new ApiWriteError(code, search.text, search.status, search.reason);
		}
		return { results: search.results, callsLeft: search.callsLeft };
	}
});
