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
 * A write handler for `/api/v1/*`, the partner of `readRoute`: checks the key for `scope`,
 * validates the JSON body when the route takes one, then answers what `write` returns (the saved
 * record). The outcome goes in the audit log either way. `write` throws an `ApiWriteError` to
 * refuse, usually through `accepted`; anything else thrown is logged and answers `failure` with a
 * 500.
 */
export function writeRoute<Body = undefined>(options: {
	scope: ApiScope;
	body?: z.ZodType<Body>;
	/** 200 when left out. */
	status?: number;
	/** Shown to the caller and logged; a sentence without its full stop. */
	failure: string;
	write: (context: { userId: string; id: string; body: Body }) => unknown;
}) {
	const { scope, body: schema, status = 200, failure, write } = options;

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
			async () => write({ userId: auth.userId, id: params.id ?? '', body }),
			{ successStatus: status, failureMessage: failure }
		);
	};
}

/** A write's answer once it went through; a refusal is thrown as the API error it answers. */
export function accepted<T extends { ok: true }>(result: T | Refusal): T {
	if (result.ok) return result;
	const code = result.status === 404 ? 'not_found' : 'conflict';
	throw new ApiWriteError(code, result.text, result.status, result.reason);
}
