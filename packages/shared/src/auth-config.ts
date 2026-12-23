import { passkey } from '@better-auth/passkey';
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, haveIBeenPwned } from 'better-auth/plugins';
import { sveltekitCookies } from 'better-auth/svelte-kit';

import { createAllowlistBeforeHook, createAllowlistSessionGuard } from './auth-allowlist';
import { createAuthAfterHooks, logPasswordResetAudit } from './auth-audit-hooks';
import type { PasskeyAddedEmailPayload, PasswordChangedEmailPayload } from './email';
import { assertNameLength } from './name-guard';

type DrizzleDb = Parameters<typeof drizzleAdapter>[0];
type SendAuthAlerts = (message: string, title: string, priority: number) => unknown;

export interface AppAuthConfig<Extra extends BetterAuthPlugin[]> {
	appName: string;
	/** Keeps each app's cookies apart when they share a parent domain. */
	cookiePrefix: string;
	secret: string;
	baseURL: string;
	nodeEnv: string | undefined;
	adminUserIds: string;
	allowedEmails: Set<string>;
	db: DrizzleDb;
	/**
	 * Keyed by Better Auth model name. Passing `passkey` turns passkeys on: the plugin breaks every
	 * query if its table is missing.
	 */
	tables: Record<string, unknown>;
	email: {
		sendPasswordResetEmail: (to: string, name: string, url: string) => Promise<unknown>;
		sendVerificationEmail: (to: string, name: string, url: string) => Promise<unknown>;
		sendPasswordChangedEmail: (payload: PasswordChangedEmailPayload) => Promise<unknown>;
		/** May reject; the audit hook logs it. */
		sendPasskeyAddedEmail: (payload: PasskeyAddedEmailPayload) => Promise<unknown>;
		sendNewUserEmail: (to: string, name: string) => unknown;
	};
	sendAuthAlerts: SendAuthAlerts;
	logger: {
		debug(message: string, meta?: unknown): void;
		info(message: string, meta?: Record<string, unknown>): void;
		error(message: string, error?: unknown): void;
	};
	getRequestEvent: Parameters<typeof sveltekitCookies>[0];
	/** Added before the SvelteKit cookie plugin, which must be last. */
	plugins?: Extra;
}

export function createAppAuth<const Extra extends BetterAuthPlugin[] = []>(
	config: AppAuthConfig<Extra>
) {
	const { appName, allowedEmails, email, sendAuthAlerts, logger } = config;
	const passkeysEnabled = 'passkey' in config.tables;
	const auditDeps = {
		logger,
		sendNewUserEmail: email.sendNewUserEmail,
		sendPasskeyAddedEmail: email.sendPasskeyAddedEmail,
		sendAuthAlerts,
		profileUrl: new URL('/profile', config.baseURL).href
	};

	// The instance only exists after `betterAuth()` returns, so these are bound just below.
	const authDb = {
		findEmail: async (_userId: string): Promise<string | undefined> => undefined,
		deletePasskeys: async (_userId: string): Promise<number> => 0
	};

	const auth = betterAuth({
		appName,
		secret: config.secret,
		baseURL: config.baseURL,
		// Without a `rateLimit` table here, DB-backed rate limiting silently no-ops.
		database: drizzleAdapter(config.db, { provider: 'sqlite', schema: config.tables }),
		verification: {
			// Hashed so a DB dump can't be replayed to take over an account.
			storeIdentifier: 'hashed'
		},
		emailAndPassword: {
			enabled: true,
			// Accounts are created by an admin only.
			disableSignUp: true,
			autoSignIn: false,
			requireEmailVerification: true,
			minPasswordLength: 12,
			maxPasswordLength: 128,
			// A reset recovers a possibly compromised account, so no existing session may survive it.
			revokeSessionsOnPasswordReset: true,
			resetPasswordTokenExpiresIn: 60 * 10, // 10 minutes
			sendResetPassword: async ({ user, url }) => {
				// Awaited: Fly can suspend the machine once the response returns, and a failure must
				// surface instead of a silent "link sent".
				await email.sendPasswordResetEmail(user.email, user.name || user.email, url);
				void sendAuthAlerts(
					`Password reset requested for user ${user.id}`,
					`${appName} - Password Reset Alert`,
					4
				);
			},
			onPasswordReset: async ({ user }) => {
				logPasswordResetAudit(user, appName, auditDeps);
				// An intruder's passkey must stop working too, and Better Auth leaves passkeys alone on
				// reset. Not thrown on failure (the password has already changed), so alert the operator.
				let passkeysRemoved = false;
				if (passkeysEnabled) {
					try {
						const removed = await authDb.deletePasskeys(user.id);
						passkeysRemoved = removed > 0;
						logger.info('Passkeys removed after password reset', { userId: user.id, removed });
					} catch (err) {
						logger.error('Failed to remove passkeys after password reset', err);
						void sendAuthAlerts(
							`Password reset for user ${user.id} could not remove their passkeys. They still sign in: remove them by hand.`,
							`${appName} - Security Alert: passkeys not removed`,
							5
						);
					}
				}
				// Not awaited: the reset has already succeeded, so a failing email must not break the
				// response.
				void email
					.sendPasswordChangedEmail({
						to: user.email,
						name: user.name || user.email,
						changedAt: new Date(),
						source: 'Password reset flow',
						passkeysRemoved
					})
					.catch((err: unknown) => logger.error('Password changed email failed', err));
			}
		},
		emailVerification: {
			// Explicit so the "expires in 1 hour" email copy stays true.
			expiresIn: 60 * 60,
			sendOnSignUp: true,
			// Otherwise the email is sent only on sign-up, and a user who missed it can never verify.
			sendOnSignIn: true,
			autoSignInAfterVerification: true,
			sendVerificationEmail: async ({ user, url }) => {
				logger.debug('✉️ Sending verification email');
				// Awaited for the same reason as the reset email above.
				await email.sendVerificationEmail(user.email, user.name || user.email, url);
			}
		},
		hooks: {
			before: createAllowlistBeforeHook(appName, allowedEmails, { sendAlert: sendAuthAlerts }),
			after: createAuthAfterHooks(appName, auditDeps)
		},
		databaseHooks: {
			user: {
				create: { before: assertNameLength },
				update: { before: assertNameLength }
			},
			session: {
				create: {
					// Backstop for every session-creating flow, not just the paths hooks.before sees.
					before: createAllowlistSessionGuard(allowedEmails, (userId) => authDb.findEmail(userId))
				}
			}
		},
		advanced: {
			cookiePrefix: config.cookiePrefix,
			useSecureCookies: true,
			ipAddress: {
				disableIpTracking: false,
				// Fly's edge sets fly-client-ip and strips any client-supplied value, so it goes first. The
				// rest can be forged; if the apps leave Fly, configure advanced.ipAddress.trustedProxies.
				ipAddressHeaders: ['fly-client-ip', 'x-forwarded-for', 'x-real-ip', 'x-client-ip']
			},
			database: {
				generateId: () => crypto.randomUUID()
			}
		},
		session: {
			expiresIn: 60 * 60 * 24 * 7, // 7 days
			updateAge: 60 * 60 * 24, // Update every 24 hours
			// No cookie cache, so a password change, ban, removal or role change takes effect on the next
			// request.
			cookieCache: {
				enabled: false
			}
		},
		trustedOrigins: [
			new URL(config.baseURL).origin,
			...(config.nodeEnv === 'development' ? ['http://localhost:5173'] : [])
		],
		rateLimit: {
			enabled: true,
			window: 60, // 1 minute
			max: 5, // max 5 requests per window per IP
			storage: config.nodeEnv === 'production' ? 'database' : 'memory'
		},
		plugins: [
			admin({
				adminUserIds: config.adminUserIds.split(','),
				defaultRole: 'user',
				adminRoles: ['admin']
			}),
			// Sends only the first 5 hex chars of the SHA-1. Fails closed: an HIBP outage blocks the
			// password change.
			haveIBeenPwned(),
			...(passkeysEnabled ? [passkey({ rpName: appName })] : []),
			// Keeps the `Extra` tuple in betterAuth's inferred plugin list; `[]` only stands in when
			// `Extra` is its `[]` default.
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `?? []` widens away from Extra
			...((config.plugins ?? []) as Extra),
			sveltekitCookies(config.getRequestEvent) // must stay the last plugin
		]
	});

	authDb.findEmail = async (userId) => {
		const { internalAdapter } = await auth.$context;
		return (await internalAdapter.findUserById(userId))?.email;
	};
	authDb.deletePasskeys = async (userId) => {
		const { adapter } = await auth.$context;
		return adapter.deleteMany({ model: 'passkey', where: [{ field: 'userId', value: userId }] });
	};

	return auth;
}
