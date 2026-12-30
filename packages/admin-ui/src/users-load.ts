import { listAdminUsers, listSessionSummaries } from '@sheppakai/shared/admin-user-actions';
import type { UserRole } from '@sheppakai/shared/admin-user-schemas';
import { isHttpError } from '@sveltejs/kit';

interface StoredUser {
	id: string;
	name: string;
	email: string;
	role?: string | null;
	banned?: boolean | null;
	banReason?: string | null;
	createdAt: Date;
}

export interface AdminUser {
	id: string;
	name: string;
	email: string;
	role: UserRole;
	/** Listed in `ADMIN_USER_IDS`, so an admin whatever `role` says. */
	envAdmin: boolean;
	banned: boolean;
	banReason: string | null;
	createdAt: Date;
	sessions: { id: string; ipAddress: string | null; createdAt: Date; expiresAt: Date }[];
}

export interface UsersData {
	users: AdminUser[];
	currentUserId: string;
	loadError?: string;
}

export function createUsersLoad(deps: {
	/** Must throw or redirect for anyone who isn't an admin. */
	assertAdmin: (locals: App.Locals) => { id: string };
	isEnvAdmin: (user: { id: string }) => boolean;
	auth: Parameters<typeof listAdminUsers<StoredUser>>[0] &
		Parameters<typeof listSessionSummaries>[0];
	logger: { error(message: string, error?: unknown): void };
}) {
	const { assertAdmin, isEnvAdmin, auth, logger } = deps;

	return async function load({
		locals,
		request
	}: {
		locals: App.Locals;
		request: Request;
	}): Promise<UsersData> {
		// Layout and page loads run in parallel, so the layout's guard isn't enough here.
		const currentUserId = assertAdmin(locals).id;

		try {
			const users = await listAdminUsers(auth, request.headers, {
				sortBy: 'name',
				sortDirection: 'asc'
			});
			const sessions = await listSessionSummaries(
				auth,
				users.map((user) => user.id)
			);
			const sessionsByUser = Map.groupBy(sessions, (session) => session.userId);

			// Copied field by field, so the page is never sent more of a user than it shows.
			return {
				currentUserId,
				users: users.map((user) => ({
					id: user.id,
					name: user.name,
					email: user.email,
					role: user.role === 'admin' ? 'admin' : 'user',
					envAdmin: isEnvAdmin(user),
					banned: Boolean(user.banned),
					banReason: user.banReason ?? null,
					createdAt: user.createdAt,
					sessions: (sessionsByUser.get(user.id) ?? []).map(
						({ id, ipAddress, createdAt, expiresAt }) => ({ id, ipAddress, createdAt, expiresAt })
					)
				}))
			};
		} catch (error) {
			if (isHttpError(error)) throw error;
			logger.error('Failed to load users', error);
			return {
				users: [],
				currentUserId,
				loadError: 'Failed to load users. Please try refreshing the page.'
			};
		}
	};
}
