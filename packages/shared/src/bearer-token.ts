export type BearerTokenFailureReason = 'missing_header' | 'invalid_scheme' | 'malformed_header';

export type BearerTokenResult =
	| { token: string; reason?: undefined }
	| { token?: undefined; reason: BearerTokenFailureReason };

/** Takes only the header, so callers can't accidentally accept a token from a URL. */
export function parseBearerToken(header: string | null): BearerTokenResult {
	if (header === null) {
		return { reason: 'missing_header' };
	}

	const parts = header.split(' ');
	if (parts.length !== 2) {
		return { reason: 'malformed_header' };
	}

	if (parts[0] !== 'Bearer') {
		return { reason: 'invalid_scheme' };
	}

	const token = parts[1];
	if (token.length === 0) {
		return { reason: 'malformed_header' };
	}

	return { token };
}
