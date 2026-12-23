import { APIError, createAuthMiddleware } from 'better-auth/api';

import type { PasskeyAddedEmailPayload } from './email';

/** `sendNewUserEmail` and `sendPasskeyAddedEmail` may reject; the others must not throw. */
export interface AuthAuditDeps {
	logger: {
		info(message: string, meta?: Record<string, unknown>): void;
		error(message: string, error?: unknown): void;
	};
	sendNewUserEmail: (to: string, name: string) => unknown;
	sendPasskeyAddedEmail: (payload: PasskeyAddedEmailPayload) => unknown;
	sendAuthAlerts: (message: string, title: string, priority: number) => unknown;
	profileUrl: string;
}

/** Undefined when the endpoint threw or returned nothing. */
function returnedRecord(returned: unknown): Record<string, unknown> | undefined {
	if (!returned || typeof returned !== 'object' || returned instanceof APIError) return undefined;
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- narrowed to a non-null object above
	return returned as Record<string, unknown>;
}

/**
 * Paths are Better Auth's own (`/sign-up/email`), not the app's routes. Use
 * `ctx.context.newSession`: `ctx.context.session` is only set by endpoints that require one.
 */
export function createAuthAfterHooks(appName: string, deps: AuthAuditDeps) {
	const { logger, sendNewUserEmail, sendPasskeyAddedEmail, sendAuthAlerts, profileUrl } = deps;

	return createAuthMiddleware(async (ctx) => {
		if (ctx.path === '/sign-up/email') {
			const newSession = ctx.context.newSession;
			if (newSession) {
				// Not awaited, so sign-up isn't slowed by Brevo; an unhandled rejection would crash the
				// process.
				Promise.resolve(sendNewUserEmail(newSession.user.email, newSession.user.name)).catch(
					(err) => logger.error('New user email failed', err)
				);
				void sendAuthAlerts(
					`New user registered: ${newSession.user.id}`,
					`${appName} - New User Alert`,
					4
				);
			}
		}
		if (ctx.path === '/sign-in/email' || ctx.path === '/passkey/verify-authentication') {
			const newSession = ctx.context.newSession;
			if (newSession) {
				// `actorId`, not `userId`/`email`/`ip`: the logger strips those in production.
				logger.info('Sign-in successful', {
					actorId: newSession.user.id,
					method: ctx.path === '/sign-in/email' ? 'password' : 'passkey'
				});
			}
		}
		if (ctx.path === '/passkey/verify-registration') {
			// Registration requires a session, so `ctx.context.session` is the user who added it.
			const passkey = returnedRecord(ctx.context.returned);
			const user = ctx.context.session?.user;
			if (passkey && user) {
				const deviceName = typeof passkey.name === 'string' && passkey.name ? passkey.name : null;
				logger.info('Passkey added', { actorId: user.id, passkeyId: passkey.id });
				// Not awaited: the passkey is already saved, so a Brevo failure mustn't fail the
				// registration.
				Promise.resolve(
					sendPasskeyAddedEmail({
						to: user.email,
						name: user.name || user.email,
						deviceName,
						addedAt: new Date(),
						profileUrl
					})
				).catch((err) => logger.error('Passkey added email failed', err));
				void sendAuthAlerts(`Passkey added for user ${user.id}`, `${appName} - Security Alert`, 4);
			}
		}
		if (ctx.path === '/passkey/delete-passkey') {
			const user = ctx.context.session?.user;
			if (returnedRecord(ctx.context.returned) && user) {
				const body: unknown = ctx.body;
				const passkeyId =
					body && typeof body === 'object' && 'id' in body ? String(body.id) : undefined;
				logger.info('Passkey removed', { actorId: user.id, passkeyId });
			}
		}
	});
}

/**
 * Called from `onPasswordReset`, not `hooks.after`: `/reset-password` sets no session on the
 * context, and a path check would also match the link click.
 */
export function logPasswordResetAudit(
	user: { id: string; email: string },
	appName: string,
	deps: Pick<AuthAuditDeps, 'logger' | 'sendAuthAlerts'>
) {
	deps.logger.info('Security event: password reset completed and sessions revoked', {
		actorId: user.id,
		timestamp: new Date().toISOString()
	});
	void deps.sendAuthAlerts(
		`Password reset completed for user ${user.id}`,
		`${appName} - Security Alert`,
		4
	);
}
