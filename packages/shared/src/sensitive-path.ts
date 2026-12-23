// These links carry the token in the path, and opening one doesn't consume it, so a logged path is
// a replayable reset link.
const RESET_TOKEN_SEGMENT = /(\/api\/auth\/reset-password\/)[^/?#\s]+/g;

export function redactSensitivePath(value: string): string {
	return value.replaceAll(RESET_TOKEN_SEGMENT, '$1[redacted]');
}
