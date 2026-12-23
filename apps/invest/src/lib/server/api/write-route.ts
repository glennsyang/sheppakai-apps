import { apiError } from '@sheppakai/shared/api-response';
import { ApiWriteError, createHandleApiWrite, parseJsonBody } from '@sheppakai/shared/api-write';
import type { z } from 'zod';

import type { ApiScope } from '#lib/api-scopes.js';
import { logger } from '#lib/server/logger.js';

import type { Refusal } from '../write-result';
import { recordApiWrite } from './audit-log';
import { requireApiKey } from './require-api-key';

const handleApiWrite = createHandleApiWrite({ recordApiWrite, logger });

type WriteEvent = { request: Request; url: URL; params: { id?: string } };

/**
 * Once `write` is done the record is saved, so a failing `record` must not fail the request: the
 * caller would send the write again.
 */
export function writeRoute<Saved extends { ok: true; id: string }, Body = undefined>(options: {
	scope: ApiScope;
	body?: z.ZodType<Body>;
	status?: number;
	failure: string;
	write: (context: {
		userId: string;
		id: string;
		body: Body;
	}) => Saved | Refusal | Promise<Saved | Refusal>;
	record?: (userId: string, saved: Saved) => unknown;
}) {
	const { scope, body: schema, status = 200, failure, write, record } = options;

	return async ({ request, url, params }: WriteEvent): Promise<Response> => {
		const auth = await requireApiKey(request, scope);
		if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

		// `Body` defaults to `undefined`, which is what a route without a schema gets.
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
		let body = undefined as Body;
		if (schema) {
			const parsed = await parseJsonBody(request, schema);
			if (!parsed.ok) return parsed.response;
			body = parsed.data;
		}

		return handleApiWrite(
			{
				apiKeyId: auth.apiKeyId,
				userId: auth.userId,
				method: request.method,
				path: url.pathname,
				action: scope
			},
			async () => {
				const saved = accepted(await write({ userId: auth.userId, id: params.id ?? '', body }));
				try {
					return (await record?.(auth.userId, saved)) ?? { id: saved.id };
				} catch (error) {
					logger.error('API: saved, but failed to read the record back', error, {
						userId: auth.userId,
						path: url.pathname
					});
					return { id: saved.id };
				}
			},
			{ successStatus: status, failureMessage: failure }
		);
	};
}

function accepted<T extends { ok: true }>(result: T | Refusal): T {
	if (result.ok) return result;
	const code = result.status === 404 ? 'not_found' : 'conflict';
	throw new ApiWriteError(code, result.text, result.status, result.reason);
}
