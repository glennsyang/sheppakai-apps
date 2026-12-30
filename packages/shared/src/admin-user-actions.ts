import { randomBytes } from 'node:crypto';

import { error, isRedirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { message, setError, type SuperValidated } from 'sveltekit-superforms/server';

import { createAdminFormAction } from './admin-form-action';
import {
	adminUserIdSchema,
	banUserSchema,
	createUserSchema,
	setPasswordSchema,
	setRoleSchema,
	type UserRole
} from './admin-user-schemas';
import { buildAllowlistCommand, isEmailAllowed } from './auth-allowlist';
import { invalidAuthForm as invalidForm } from './auth-form-handler';
import { getBetterAuthErrorCode } from './better-auth-errors';
import type { PasswordChangedEmailPayload } from './email';

const ADMIN_USER_LIST_LIMIT = 500;

interface ListUsersApi<U> {
	listUsers(ctx: {
		query: { limit: number; sortBy: string; sortDirection: 'asc' | 'desc' };
		headers: Headers;
	}): Promise<{ users: U[] }>;
}

/**
 * Goes through the `admin` plugin so better-auth's own admin check runs. Callers that catch must
 * rethrow `HttpError` first.
 */
export async function listAdminUsers<U>(
	auth: { api: ListUsersApi<U> },
	headers: Headers,
	sort: { sortBy: string; sortDirection: 'asc' | 'desc' }
): Promise<U[]> {
	try {
		const { users } = await auth.api.listUsers({
			query: { limit: ADMIN_USER_LIST_LIMIT, ...sort },
			headers
		});
		return users;
	} catch (err) {
		if (err instanceof APIError && (err.statusCode === 401 || err.statusCode === 403)) {
			error(403, 'Forbidden');
		}
		throw err;
	}
}

type SessionSummary = {
	id: string;
	userId: string;
	ipAddress: string | null;
	createdAt: Date;
	expiresAt: Date;
};

interface SessionListAuth {
	$context: Promise<{
		adapter: {
			findMany<T>(data: {
				model: string;
				where?: { field: string; value: string[]; operator: 'in' }[];
				select?: string[];
				sortBy?: { field: string; direction: 'asc' | 'desc' };
				limit?: number;
			}): Promise<T[]>;
		};
	}>;
}

const SESSION_FIELDS: (keyof SessionSummary)[] = [
	'id',
	'userId',
	'ipAddress',
	'createdAt',
	'expiresAt'
];

/** One query for every listed user, newest first. `auth.api.listUserSessions` takes one user. */
export async function listSessionSummaries(
	auth: SessionListAuth,
	userIds: string[]
): Promise<SessionSummary[]> {
	if (userIds.length === 0) return [];

	const { adapter } = await auth.$context;
	const sessions = await adapter.findMany<SessionSummary>({
		model: 'session',
		where: [{ field: 'userId', operator: 'in', value: userIds }],
		select: SESSION_FIELDS,
		sortBy: { field: 'createdAt', direction: 'desc' },
		// The adapter silently stops at 100 rows without one.
		limit: 10_000
	});

	// Copied field by field: not every adapter honours `select`, and `token` is a bearer credential.
	return sessions.map(({ id, userId, ipAddress, createdAt, expiresAt }) => ({
		id,
		userId,
		ipAddress: ipAddress ?? null,
		createdAt,
		expiresAt
	}));
}

type MessageStatus = NonNullable<Parameters<typeof message>[2]>['status'];
type TargetUser = { id: string; email: string; name: string };

function isErrorStatus(code: number): code is NonNullable<MessageStatus> {
	return Number.isInteger(code) && code >= 400 && code <= 599;
}

interface AdminLogger {
	info(message: string, meta?: Record<string, unknown>): void;
	warn(message: string, meta?: Record<string, unknown>): void;
	error(message: string, error?: unknown): void;
}

/**
 * `APIError` is an expected rejection: show its message and log at `warn`. Anything else is a
 * generic 500.
 */
function createAdminActionError(logger: AdminLogger) {
	return function adminActionError<T extends Record<string, unknown>>(
		form: SuperValidated<T>,
		fallback: string,
		err: unknown
	) {
		if (isRedirect(err)) throw err;
		if (err instanceof APIError) {
			logger.warn(fallback, { status: err.statusCode, reason: err.message });
			return message(
				form,
				{ type: 'error', text: err.body?.message || fallback },
				{ status: isErrorStatus(err.statusCode) ? err.statusCode : 400 }
			);
		}
		logger.error(fallback, err);
		return message(form, { type: 'error', text: fallback }, { status: 500 });
	};
}

interface AdminAuthApi {
	setRole(ctx: {
		body: { userId: string; role: UserRole };
		headers: Headers;
	}): Promise<{ user: { email: string } }>;
	banUser(ctx: {
		body: { userId: string; banReason?: string };
		headers: Headers;
	}): Promise<{ user: { email: string } }>;
	unbanUser(ctx: { body: { userId: string }; headers: Headers }): Promise<unknown>;
	removeUser(ctx: { body: { userId: string }; headers: Headers }): Promise<unknown>;
	getUser(ctx: { query: { id: string }; headers: Headers }): Promise<TargetUser>;
	createUser(ctx: {
		body: { name: string; email: string; role: UserRole; password: string };
		headers: Headers;
	}): Promise<{ user: TargetUser }>;
}

export interface AdminUserActionsDeps {
	appName: string;
	auth: { api: AdminAuthApi };
	isAdminUser: (user: { id: string; role?: string | null }) => boolean;
	allowedEmails: Set<string>;
	flyAppName?: string;
	/** Throws when the send fails. */
	sendWelcome: (user: TargetUser) => Promise<void>;
	/** Must not throw. */
	sendAuthAlerts: (message: string, title: string, priority: number) => unknown;
	logger: AdminLogger;
	/** So unbanning or re-promoting a user doesn't quietly bring the old keys back. */
	disableApiKeysForUser?: (userId: string) => Promise<number>;
}

export function createAdminUserActions(deps: AdminUserActionsDeps) {
	const { appName, auth, isAdminUser, allowedEmails, sendAuthAlerts, logger } = deps;

	function alert(text: string, title: string) {
		return sendAuthAlerts(text, `${appName} - ${title}`, 3);
	}

	const adminAction = createAdminFormAction(isAdminUser);

	const adminActionError = createAdminActionError(logger);

	async function disableKeysAfter(action: 'ban' | 'demotion', userId: string) {
		if (!deps.disableApiKeysForUser) return true;
		try {
			const count = await deps.disableApiKeysForUser(userId);
			if (count > 0) {
				logger.info(`Disabled API keys after ${action}`, { targetUserId: userId, count });
			}
			return true;
		} catch (err) {
			logger.error(`Failed to disable API keys after ${action}`, {
				targetUserId: userId,
				error: err
			});
			return false;
		}
	}

	const allowlistCommandFor = (email: string) =>
		buildAllowlistCommand(allowedEmails, email, deps.flyAppName);

	return {
		setRole: adminAction(
			setRoleSchema,
			async ({ request }, form, admin) => {
				const { userId, role } = form.data;
				if (userId === admin.id) {
					return invalidForm(form, 'You cannot change your own role');
				}

				try {
					await auth.api.setRole({
						body: { userId, role },
						headers: request.headers
					});
					logger.info('User role changed by admin', {
						actorId: admin.id,
						targetUserId: userId,
						role
					});
					await alert(
						`🔑 Admin ${admin.id} set user ${userId}'s role to ${role}.`,
						'Role Changed Alert'
					);
				} catch (err) {
					return adminActionError(form, 'Failed to change user role', err);
				}

				// A user listed in ADMIN_USER_IDS stays an admin whatever their role, so their keys stay
				// valid.
				const demoted = !isAdminUser({ id: userId, role });
				if (demoted && !(await disableKeysAfter('demotion', userId))) {
					return message(
						form,
						{ type: 'error', text: 'Role changed, but failed to disable their API keys' },
						{ status: 500 }
					);
				}

				return message(form, { type: 'success', text: `Role changed to ${role}.` });
			},
			{ invalidMessage: 'Invalid role change request' }
		),

		banUser: adminAction(
			banUserSchema,
			async ({ request }, form, admin) => {
				const { userId, banReason } = form.data;
				if (userId === admin.id) {
					return invalidForm(form, 'You cannot ban yourself');
				}

				try {
					// better-auth also revokes the user's sessions, so a ban takes effect immediately.
					await auth.api.banUser({
						body: { userId, ...(banReason ? { banReason } : {}) },
						headers: request.headers
					});
					logger.info('User banned by admin', { actorId: admin.id, targetUserId: userId });
					await alert(`🚫 Admin ${admin.id} banned user ${userId}.`, 'User Banned Alert');
				} catch (err) {
					return adminActionError(form, 'Failed to ban user', err);
				}

				if (!(await disableKeysAfter('ban', userId))) {
					return message(
						form,
						{ type: 'error', text: 'User banned, but failed to disable their API keys' },
						{ status: 500 }
					);
				}

				return message(form, { type: 'success', text: 'User banned.' });
			},
			{ invalidMessage: 'Invalid ban request' }
		),

		unbanUser: adminAction(
			adminUserIdSchema,
			async ({ request }, form, admin) => {
				const { userId } = form.data;
				try {
					await auth.api.unbanUser({ body: { userId }, headers: request.headers });
					logger.info('User unbanned by admin', { actorId: admin.id, targetUserId: userId });
				} catch (err) {
					return adminActionError(form, 'Failed to unban user', err);
				}

				return message(form, { type: 'success', text: 'User unbanned.' });
			},
			{ invalidMessage: 'User ID is required' }
		),

		removeUser: adminAction(
			adminUserIdSchema,
			async ({ request }, form, admin) => {
				const { userId } = form.data;
				if (userId === admin.id) {
					return invalidForm(form, 'You cannot remove your own account');
				}

				try {
					// Look the user up first so a missing user surfaces as better-auth's 404.
					await auth.api.getUser({
						query: { id: userId },
						headers: request.headers
					});
					await auth.api.removeUser({ body: { userId }, headers: request.headers });
					logger.info('User removed by admin', { actorId: admin.id, targetUserId: userId });
					await alert(`🗑️ Admin ${admin.id} removed user ${userId}.`, 'User Removed Alert');
				} catch (err) {
					return adminActionError(form, 'Failed to remove user', err);
				}

				return message(form, { type: 'success', text: 'User removed.' });
			},
			{ invalidMessage: 'User ID is required' }
		),

		createUser: adminAction(createUserSchema, async ({ request }, form, admin) => {
			const { name, email, role } = form.data;

			let created: TargetUser;
			try {
				// A throwaway password nobody ever sees; the user sets their own from the welcome email.
				const result = await auth.api.createUser({
					body: { name, email, role, password: randomBytes(32).toString('base64url') },
					headers: request.headers
				});
				created = result.user;
			} catch (err) {
				const code = getBetterAuthErrorCode(err);
				if (code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' || code === 'USER_ALREADY_EXISTS') {
					return setError(form, 'email', 'A user with this email already exists.');
				}
				return adminActionError(form, 'Failed to create user', err);
			}

			logger.info('User created by admin', { actorId: admin.id, targetUserId: created.id, role });
			await alert(
				`👤 Admin ${admin.id} created ${role} account ${created.id}.`,
				'User Created Alert'
			);

			// The app can't change the ALLOWED_EMAILS secret, so hold the welcome email until the address
			// can actually sign in.
			if (!isEmailAllowed(allowedEmails, email)) {
				form.message = {
					type: 'success',
					text: `User created. Add ${email} to ALLOWED_EMAILS, then send the welcome email.`
				};
				return { form, allowlistCommand: allowlistCommandFor(email) };
			}

			try {
				await deps.sendWelcome(created);
			} catch (err) {
				logger.error('User created but welcome email failed', { targetUserId: created.id, err });
				// 200, not 5xx: the account exists, so the page should still refresh its user list.
				return message(form, {
					type: 'error',
					text: 'User created, but the welcome email failed to send. Use "Send welcome email" to retry.'
				});
			}

			return message(form, {
				type: 'success',
				text: `User created and welcome email sent to ${email}.`
			});
		}),

		sendWelcomeEmail: adminAction(
			adminUserIdSchema,
			async ({ request }, form, admin) => {
				try {
					const target = await auth.api.getUser({
						query: { id: form.data.userId },
						headers: request.headers
					});

					if (!isEmailAllowed(allowedEmails, target.email)) {
						return invalidForm(
							form,
							`${target.email} isn't in ALLOWED_EMAILS yet. Run: ${allowlistCommandFor(target.email)}`
						);
					}

					await deps.sendWelcome(target);
					logger.info('Welcome email sent by admin', {
						actorId: admin.id,
						targetUserId: target.id
					});
					await alert(
						`✉️ Admin ${admin.id} sent a welcome email to user ${target.id}.`,
						'Welcome Email Alert'
					);

					return message(form, { type: 'success', text: `Welcome email sent to ${target.email}.` });
				} catch (err) {
					return adminActionError(form, 'Failed to send welcome email', err);
				}
			},
			{ invalidMessage: 'User ID is required' }
		)
	};
}

interface AdminCredentialActionsDeps {
	appName: string;
	auth: {
		api: {
			getUser: AdminAuthApi['getUser'];
			setUserPassword(ctx: {
				body: { userId: string; newPassword: string };
				headers: Headers;
			}): Promise<unknown>;
			revokeUserSessions(ctx: { body: { userId: string }; headers: Headers }): Promise<unknown>;
		};
		$context: Promise<{
			adapter: {
				deleteMany(data: {
					model: string;
					where: { field: string; value: string }[];
				}): Promise<number>;
			};
		}>;
	};
	isAdminUser: AdminUserActionsDeps['isAdminUser'];
	sendPasswordChangedEmail: (payload: PasswordChangedEmailPayload) => Promise<unknown>;
	sendAuthAlerts: AdminUserActionsDeps['sendAuthAlerts'];
	logger: AdminLogger;
}

/** Separate from `createAdminUserActions`, so an app opts in to acting on users' credentials. */
export function createAdminCredentialActions(deps: AdminCredentialActionsDeps) {
	const { appName, auth, sendAuthAlerts, logger } = deps;
	const adminAction = createAdminFormAction(deps.isAdminUser);
	const adminActionError = createAdminActionError(logger);

	/**
	 * The account may be compromised, so whoever is signed in must be locked out, as on a self-service
	 * reset. better-auth leaves both sessions and passkeys alone here.
	 */
	async function lockOut(userId: string, headers: Headers) {
		const { adapter } = await auth.$context;
		const [sessions, passkeys] = await Promise.allSettled([
			auth.api.revokeUserSessions({ body: { userId }, headers }),
			adapter.deleteMany({ model: 'passkey', where: [{ field: 'userId', value: userId }] })
		]);
		for (const result of [sessions, passkeys]) {
			if (result.status === 'rejected') {
				logger.error('Failed to lock out a user after setting their password', {
					targetUserId: userId,
					error: result.reason
				});
			}
		}
		return {
			complete: sessions.status === 'fulfilled' && passkeys.status === 'fulfilled',
			passkeysRemoved: passkeys.status === 'fulfilled' && passkeys.value > 0
		};
	}

	return {
		setPassword: adminAction(setPasswordSchema, async ({ request }, form, admin) => {
			const { userId, newPassword } = form.data;
			// The Profile page asks for the current password; this action must not be a way around that.
			if (userId === admin.id) {
				return invalidForm(form, 'Change your own password on your Profile page');
			}

			let target: TargetUser;
			try {
				target = await auth.api.getUser({ query: { id: userId }, headers: request.headers });
				await auth.api.setUserPassword({
					body: { userId, newPassword },
					headers: request.headers
				});
				logger.info('User password set by admin', { actorId: admin.id, targetUserId: userId });
			} catch (err) {
				return adminActionError(form, 'Failed to set user password', err);
			}

			const { complete, passkeysRemoved } = await lockOut(userId, request.headers);
			await sendAuthAlerts(
				`🔐 Admin ${admin.id} set a new password for user ${userId}.${complete ? '' : ' Their sessions or passkeys could not be removed.'}`,
				`${appName} - Password Set Alert`,
				3
			);
			try {
				await deps.sendPasswordChangedEmail({
					to: target.email,
					name: target.name || target.email,
					changedAt: new Date(),
					source: 'Set by an admin',
					passkeysRemoved
				});
			} catch (err) {
				logger.error('Password changed email failed', err);
			}

			if (!complete) {
				return message(
					form,
					{
						type: 'error',
						text: 'Password set, but they may still be signed in elsewhere. Try again.'
					},
					{ status: 500 }
				);
			}
			return message(form, { type: 'success', text: 'Password set.' });
		}),

		revokeSession: adminAction(
			adminUserIdSchema,
			async ({ request }, form, admin) => {
				const { userId } = form.data;
				try {
					await auth.api.revokeUserSessions({ body: { userId }, headers: request.headers });
					logger.info('User sessions revoked by admin', {
						actorId: admin.id,
						targetUserId: userId
					});
					await sendAuthAlerts(
						`🚪 Admin ${admin.id} revoked user ${userId}'s sessions.`,
						`${appName} - Sessions Revoked Alert`,
						3
					);
				} catch (err) {
					return adminActionError(form, 'Failed to revoke sessions', err);
				}

				return message(form, { type: 'success', text: 'Sessions revoked.' });
			},
			{ invalidMessage: 'User ID is required' }
		)
	};
}
