import { apiError, apiSuccess } from '@sheppakai/shared/api-response';
import { ApiWriteError, parseQuery } from '@sheppakai/shared/api-write';
import { z } from 'zod';

import type { ApiScope } from '#lib/api-scopes.js';
import { logger } from '#lib/server/logger.js';

import { requireApiKey } from './require-api-key';

type ReadEvent = { request: Request; url: URL; params: { id?: string } };

/**
 * A `GET /api/v1/*` handler: checks the key for `scope`, validates the query string, then answers
 * what `read` returns for the key's owner. `undefined` from `read` is a 404 saying `notFound`;
 * a thrown `ApiWriteError` answers as itself; anything else thrown is logged and answers `failure`
 * with a 500.
 */
export function readRoute<Query = Record<string, never>>(options: {
	scope: ApiScope;
	query?: z.ZodType<Query>;
	/** Shown to the caller and logged; a sentence without its full stop. */
	failure: string;
	notFound?: string;
	read: (context: { userId: string; id: string; query: Query }) => unknown;
}) {
	const { scope, failure, notFound = 'Not found.', read } = options;
	// `Query` defaults to the empty object this parses to when the route takes no query.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
	const schema = (options.query ?? z.object({})) as z.ZodType<Query>;

	return async ({ request, url, params }: ReadEvent): Promise<Response> => {
		const auth = await requireApiKey(request, scope);
		if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

		const parsed = parseQuery(url, schema);
		if (!parsed.ok) return parsed.response;

		try {
			const data = await read({
				userId: auth.userId,
				id: params.id ?? '',
				query: parsed.data
			});
			if (data === undefined) return apiError('not_found', notFound, 404);
			return apiSuccess(data);
		} catch (error) {
			if (error instanceof ApiWriteError) {
				return apiError(error.code, error.message, error.status, error.reason);
			}
			logger.error(`API: ${failure}`, error, { userId: auth.userId });
			return apiError('internal_error', `${failure}.`, 500);
		}
	};
}
