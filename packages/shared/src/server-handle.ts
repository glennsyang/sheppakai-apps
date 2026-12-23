import { redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';

import { isUserAccessAllowed } from './auth-allowlist';
import { SIGN_IN_ROUTE } from './auth-routes';
import { redactSensitivePath } from './sensitive-path';

export interface RequestLogger {
	child(context: Record<string, unknown>): RequestLogger;
	info(message: string, meta?: Record<string, unknown>): void;
	warn(message: string, meta?: Record<string, unknown>): void;
	error(message: string, error?: unknown, meta?: Record<string, unknown>): void;
}

type SessionLookup = {
	session: { token: string };
	user: {
		id: string;
		email: string;
		banned?: boolean | null;
		banExpires?: Date | string | null;
	};
} | null;

export type ServerHandleAuth = Parameters<typeof svelteKitHandler>[0]['auth'] & {
	api: {
		getSession(context: { headers: Headers }): Promise<SessionLookup>;
		revokeSession(context: { body: { token: string }; headers: Headers }): Promise<unknown>;
	};
};

interface ServerHandleOptions {
	auth: ServerHandleAuth;
	logger: RequestLogger;
	allowedEmails: Set<string>;
	dev: boolean;
	building: boolean;
	/**
	 * Route-id prefixes, e.g. `'/(app)'`. Anonymous requests are redirected before any load or action
	 * runs.
	 */
	protectedRoutes?: readonly string[];
}

function isProtectedRoute(routeId: string | null, prefixes: readonly string[]): boolean {
	if (!routeId) return false;
	return prefixes.some((prefix) => routeId === prefix || routeId.startsWith(`${prefix}/`));
}

export function createServerHandle(options: ServerHandleOptions): Handle {
	const { auth, logger, allowedEmails, dev, building, protectedRoutes = [] } = options;

	return async ({ event, resolve }) => {
		if (dev && event.url.pathname === '/.well-known/appspecific/com.chrome.devtools.json') {
			return new Response(undefined, { status: 404 });
		}

		const requestId = crypto.randomUUID();
		event.locals.requestId = requestId;
		event.locals.user = null;
		event.locals.session = null;

		let requestLogger = logger.child({
			requestId,
			method: event.request.method,
			url: redactSensitivePath(event.url.pathname)
		});

		const startTime = Date.now();

		requestLogger.info('Incoming request', {
			userAgent: event.request.headers.get('user-agent')
		});

		const session = await auth.api.getSession({
			headers: event.request.headers
		});

		// Otherwise only checked when a session is created, so a banned or removed user would keep a
		// self-extending session.
		if (session && !isUserAccessAllowed(session.user, allowedEmails)) {
			requestLogger.warn('Session rejected', {
				userId: session.user.id,
				reason: 'owner_not_allowed'
			});
			try {
				await auth.api.revokeSession({
					body: { token: session.session.token },
					headers: event.request.headers
				});
			} catch (err) {
				requestLogger.error('Failed to revoke disallowed session', err, {
					userId: session.user.id
				});
			}
		} else if (session) {
			// better-auth types optional DB fields with `?:` while the Drizzle schemas use
			// `| null`; runtime values are always string | null (never undefined), so the
			// cast is safe.
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `?:` vs `| null`, see above
			event.locals.session = session.session as NonNullable<typeof event.locals.session>;
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `?:` vs `| null`, see above
			event.locals.user = session.user as NonNullable<typeof event.locals.user>;

			requestLogger = requestLogger.child({ userId: session.user.id });
		}

		// A layout load is no reliable guard: `__data.json?x-sveltekit-invalidated=…` can skip it and
		// run only the page load.
		if (!event.locals.user && isProtectedRoute(event.route.id, protectedRoutes)) {
			requestLogger.info('Unauthenticated request to protected route', {
				routeId: event.route.id,
				isDataRequest: event.isDataRequest
			});
			throw redirect(303, SIGN_IN_ROUTE);
		}

		const response = await svelteKitHandler({ event, resolve, auth, building });

		requestLogger.info('Request completed', {
			status: response.status,
			duration: `${Date.now() - startTime}ms`
		});

		response.headers.set('X-Frame-Options', 'DENY');
		response.headers.set('X-Content-Type-Options', 'nosniff');
		response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
		response.headers.set('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
		// Prevents reverse tabnabbing, and no-cors loading of our responses from other origins.
		response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
		response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
		response.headers.set('X-Request-ID', requestId);

		if (!dev) {
			response.headers.set(
				'Strict-Transport-Security',
				'max-age=31536000; includeSubDomains; preload'
			);
		}

		// Do NOT set Content-Security-Policy here: it would override SvelteKit's nonce-bearing header.
		// See docs/CSP.md.

		return response;
	};
}

/**
 * Only `'unknown'` errors are logged; the other kinds are expected. Not wrapped in
 * Sentry.handleErrorWithSentry(): logger.error() already reports to Sentry.
 */
export function createHandleError(options: {
	logger: RequestLogger;
	dev: boolean;
}): HandleServerError {
	const { logger, dev } = options;

	return ({ kind, error, event }) => {
		const requestId = event.locals.requestId ?? 'unknown';

		if (kind !== 'unknown') {
			return { ...error, requestId };
		}

		logger.error('Unhandled server error', error, {
			requestId,
			userId: event.locals.user?.id ?? 'anonymous',
			url: redactSensitivePath(event.url.pathname),
			method: event.request.method,
			status: 500,
			userAgent: event.request.headers.get('user-agent')
		});

		return {
			message: dev ? 'Internal Error' : 'An unexpected error occurred',
			requestId
		};
	};
}
