import type { ZodType } from 'zod';

import type { ApiAuditEntry } from './api-audit-log';
import { apiError, apiSuccess, type ApiErrorCode } from './api-response';

/** For expected, user-facing failures, which map to an `apiError` response instead of a 500. */
export class ApiWriteError extends Error {
	code: ApiErrorCode;
	status: number;
	reason?: string;

	constructor(code: ApiErrorCode, message: string, status: number, reason?: string) {
		super(message);
		this.name = 'ApiWriteError';
		this.code = code;
		this.status = status;
		this.reason = reason;
	}
}

export async function parseJsonBody<T>(
	request: Request,
	schema: ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return {
			ok: false,
			response: apiError('invalid_json', 'Request body must be valid JSON.', 400)
		};
	}

	return validate(body, schema);
}

export function parseQuery<T>(
	url: URL,
	schema: ZodType<T>
): { ok: true; data: T } | { ok: false; response: Response } {
	return validate(Object.fromEntries(url.searchParams), schema);
}

function validate<T>(
	input: unknown,
	schema: ZodType<T>
): { ok: true; data: T } | { ok: false; response: Response } {
	const parsed = schema.safeParse(input);
	if (!parsed.success) {
		return {
			ok: false,
			response: apiError(
				'validation_failed',
				parsed.error.issues.map((i) => i.message).join('; '),
				400
			)
		};
	}

	return { ok: true, data: parsed.data };
}

type WriteContext = Omit<ApiAuditEntry, 'statusCode'>;

/** Every outcome is audited, success or failure (docs/API_CONVENTIONS.md). */
export function createHandleApiWrite(deps: {
	recordApiWrite: (entry: ApiAuditEntry) => Promise<void>;
	logger: { error(message: string, error?: unknown): void };
}) {
	const { recordApiWrite, logger } = deps;

	return async function handleApiWrite<T>(
		context: WriteContext,
		perform: () => Promise<T>,
		options: { successStatus?: number; failureMessage: string }
	): Promise<Response> {
		const successStatus = options.successStatus ?? 201;

		try {
			const result = await perform();
			await recordApiWrite({ ...context, statusCode: successStatus });
			return apiSuccess(result, successStatus);
		} catch (error) {
			const statusCode = error instanceof ApiWriteError ? error.status : 500;
			await recordApiWrite({ ...context, statusCode });

			if (error instanceof ApiWriteError) {
				return apiError(error.code, error.message, error.status, error.reason);
			}

			logger.error(`API: ${options.failureMessage}`, error);
			return apiError('internal_error', `${options.failureMessage}.`, 500);
		}
	};
}
