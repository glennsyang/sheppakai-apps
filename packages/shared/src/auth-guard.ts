import type { RequestEvent } from '@sveltejs/kit';
import { error, fail, redirect } from '@sveltejs/kit';

import { SIGN_IN_ROUTE } from './auth-routes';

type AuthenticatedUser = NonNullable<App.Locals['user']>;

export function requireAuth<
	T,
	Params extends Partial<Record<string, string>> = Partial<Record<string, string>>
>(
	handler: (event: RequestEvent<Params>, user: AuthenticatedUser) => Promise<T>
): (event: RequestEvent<Params>) => Promise<T | ReturnType<typeof fail>> {
	return async (event: RequestEvent<Params>) => {
		if (!event.locals.user) {
			return fail(401, { error: 'Unauthorized' });
		}
		return handler(event, event.locals.user);
	};
}

/** For load functions under the (app) guard: narrows the type without non-null assertions. */
export function getUser(locals: App.Locals): AuthenticatedUser {
	if (!locals.user) {
		throw redirect(302, SIGN_IN_ROUTE);
	}
	return locals.user;
}

type RoleFields = { id: string; role?: string | null };

/**
 * The same rule the better-auth `admin` plugin applies, so an admin bootstrapped by id is never
 * 403'd. `getAdminUserIds` is read lazily, so importing the guards never touches the env.
 */
export function createAdminGuards(getAdminUserIds: () => string) {
	function isEnvAdmin(user: { id: string }): boolean {
		return getAdminUserIds()
			.split(',')
			.some((id) => id.trim() !== '' && id.trim() === user.id);
	}

	function isAdminUser(user: RoleFields): boolean {
		return user.role === 'admin' || isEnvAdmin(user);
	}

	/** For actions; returns `fail(401)` or `fail(403)`. */
	function requireAdmin<
		T,
		Params extends Partial<Record<string, string>> = Partial<Record<string, string>>
	>(
		handler: (event: RequestEvent<Params>, user: AuthenticatedUser) => Promise<T>
	): (event: RequestEvent<Params>) => Promise<T | ReturnType<typeof fail>> {
		return async (event: RequestEvent<Params>) => {
			if (!event.locals.user) {
				return fail(401, { error: 'Unauthorized' });
			}
			if (!isAdminUser(event.locals.user)) {
				return fail(403, { error: 'Forbidden' });
			}
			return handler(event, event.locals.user);
		};
	}

	/** For load functions; redirects when signed out, throws `error(403)` when not an admin. */
	function assertAdmin(locals: App.Locals): AuthenticatedUser {
		const user = getUser(locals);
		if (!isAdminUser(user)) {
			throw error(403, 'Forbidden');
		}
		return user;
	}

	return { isAdminUser, isEnvAdmin, requireAdmin, assertAdmin };
}
