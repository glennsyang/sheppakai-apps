import { BASE_ERROR_CODES } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';

const GUARDED_PATHS = new Set(['/sign-up/email', '/sign-in/email']);

/** Exact match after trim + lowercase, never a substring. */
export function parseAllowedEmails(raw: string): Set<string> {
	return new Set(
		raw
			.split(',')
			.map((email) => email.trim().toLowerCase())
			.filter(Boolean)
	);
}

export function isEmailAllowed(allowedEmails: Set<string>, email: string): boolean {
	return allowedEmails.has(email.trim().toLowerCase());
}

/**
 * `fly secrets set` replaces the whole value, so this carries the current list plus the new email.
 */
export function buildAllowlistCommand(
	allowedEmails: Set<string>,
	email: string,
	appName = '<app>'
): string {
	const emails = [...new Set([...allowedEmails, email.trim().toLowerCase()])];
	return `fly secrets set ALLOWED_EMAILS="${emails.join(',')}" -a ${appName}`;
}

type BanFields = { banned?: boolean | null; banExpires?: Date | string | null };

/**
 * The plugin clears an expired ban only on the next sign-in, so the row can still read `banned:
 * true`.
 */
export function isBanActive(user: BanFields, now: Date = new Date()): boolean {
	if (!user.banned) {
		return false;
	}
	return user.banExpires == null || new Date(user.banExpires).getTime() > now.getTime();
}

/**
 * The gates below only run when a session is created; this revokes access for someone banned or
 * removed from `ALLOWED_EMAILS` later.
 */
export function isUserAccessAllowed(
	user: { email: string } & BanFields,
	allowedEmails: Set<string>
): boolean {
	return isEmailAllowed(allowedEmails, user.email) && !isBanActive(user);
}

/** Must not throw. */
type SendAlert = (message: string, title: string, priority: number) => unknown;

const DEFAULT_ALERT_WINDOW_MS = 5 * 60 * 1000;
// Fixed, not the submitted password: before-hooks run ahead of the body's length limits.
const TIMING_DUMMY_PASSWORD = 'allowlist-timing-dummy-password';

/**
 * A blocked email gets the same error and the same password-hash cost as a wrong password, so
 * neither reveals the allowlist. Alerts are debounced so a flood can't spam the operator.
 */
export function createAllowlistBeforeHook(
	appName: string,
	allowedEmails: Set<string>,
	{
		sendAlert,
		alertWindowMs = DEFAULT_ALERT_WINDOW_MS,
		now = Date.now
	}: { sendAlert: SendAlert; alertWindowMs?: number; now?: () => number }
) {
	let lastAlertAt = -Infinity;
	let suppressed = 0;

	return createAuthMiddleware(async (ctx) => {
		if (!GUARDED_PATHS.has(ctx.path)) {
			return;
		}
		const email = typeof ctx.body?.email === 'string' ? ctx.body.email.trim().toLowerCase() : '';
		if (email && allowedEmails.has(email)) {
			return;
		}
		const timestamp = now();
		if (timestamp - lastAlertAt >= alertWindowMs) {
			const suppressedNote = suppressed ? ` (+${suppressed} more suppressed since last alert)` : '';
			lastAlertAt = timestamp;
			suppressed = 0;
			void sendAlert(
				`⚠️ Blocked ${ctx.path} attempt for a non-allowlisted email${suppressedNote} at ${new Date(timestamp).toISOString()}.`,
				`${appName} - Security Alert`,
				3
			);
		} else {
			suppressed++;
		}
		await ctx.context.password.hash(TIMING_DUMMY_PASSWORD);
		throw APIError.from('UNAUTHORIZED', BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD);
	});
}

/**
 * Closes the session-creating flows the before-hook doesn't see, notably verify-email's
 * `autoSignInAfterVerification`.
 */
export function createAllowlistSessionGuard(
	allowedEmails: Set<string>,
	findUserEmail: (userId: string) => Promise<string | undefined>
) {
	return async (session: { userId: string }) => {
		const email = (await findUserEmail(session.userId))?.trim().toLowerCase();
		if (email && allowedEmails.has(email)) {
			return;
		}
		throw APIError.from('UNAUTHORIZED', BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD);
	};
}
