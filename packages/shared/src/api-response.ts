export type ApiErrorCode =
	| 'missing_header'
	| 'invalid_scheme'
	| 'malformed_header'
	| 'invalid_api_key'
	| 'unauthorized'
	| 'rate_limited'
	| 'validation_failed'
	| 'invalid_json'
	| 'not_found'
	| 'conflict'
	| 'internal_error';

export function apiSuccess<T>(data: T, status = 200): Response {
	return Response.json({ data }, { status });
}

/** `reason` tells apart rule violations that share one `code`. */
export function apiError(
	code: ApiErrorCode,
	message: string,
	status: number,
	reason?: string
): Response {
	return Response.json(
		{ error: reason ? { code, message, reason } : { code, message } },
		{ status }
	);
}
