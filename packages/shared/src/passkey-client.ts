import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/svelte';

export function createPasskeyAuthClient() {
	return createAuthClient({ plugins: [passkeyClient()] });
}

export function isPasskeySupported(): boolean {
	return typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function';
}

export const PASSKEY_NOT_FOUND_MESSAGE =
	'No passkey found for this device. Sign in with your password, then add one from Profile.';
export const PASSKEY_ALREADY_REGISTERED_MESSAGE =
	'This device already has a passkey for your account.';
export const PASSKEY_SESSION_NOT_FRESH_MESSAGE =
	'For your security, sign out and sign in again before adding a passkey.';
export const PASSKEY_GENERIC_MESSAGE =
	'Passkey sign-in did not work. Try again, or sign in with your password.';

/**
 * The user dismissed the prompt, or it was aborted. Browsers report "no matching passkey" as the
 * same `NotAllowedError` on purpose.
 */
const SILENT_CODES = new Set([
	'NotAllowedError',
	'AbortError',
	'AUTH_CANCELLED',
	'REGISTRATION_CANCELLED',
	'ERROR_CEREMONY_ABORTED',
	'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY'
]);

type ErrorLike = { name?: unknown; code?: unknown; message?: unknown };

function asErrorLike(value: unknown): ErrorLike | undefined {
	return value && typeof value === 'object' ? value : undefined;
}

/** `null` when the user cancelled. Accepts a thrown error or a Better Auth `error` result. */
export function passkeyErrorMessage(error: unknown): string | null {
	const err = asErrorLike(error);
	if (!err) return PASSKEY_GENERIC_MESSAGE;

	const code = typeof err.code === 'string' ? err.code : undefined;
	const name = typeof err.name === 'string' ? err.name : undefined;
	if ((code && SILENT_CODES.has(code)) || (name && SILENT_CODES.has(name))) return null;

	if (code === 'PASSKEY_NOT_FOUND') return PASSKEY_NOT_FOUND_MESSAGE;
	if (code === 'PREVIOUSLY_REGISTERED' || code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
		return PASSKEY_ALREADY_REGISTERED_MESSAGE;
	}
	if (code === 'SESSION_NOT_FRESH') return PASSKEY_SESSION_NOT_FRESH_MESSAGE;
	if (code === 'BANNED_USER' || code === 'INVALID_EMAIL_OR_PASSWORD') {
		return typeof err.message === 'string' && err.message ? err.message : PASSKEY_GENERIC_MESSAGE;
	}
	return PASSKEY_GENERIC_MESSAGE;
}
