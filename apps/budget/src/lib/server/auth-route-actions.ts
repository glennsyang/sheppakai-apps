import { BETTER_AUTH_SECRET } from '$app/env/private';
import { createAuthRouteActions } from '@sheppakai/shared/auth-route-actions';

// The shared `(auth)` page loads and actions, bound to this app's Better Auth instance,
// logger, post-login route and push subscriptions (sign-out removes this device's).
import { POST_LOGIN_ROUTE } from '#lib/auth-routes.js';
import { handleAuthFormAction } from '#lib/server/actions/auth-form-handler.js';
import { auth } from '#lib/server/auth.js';
import { logger } from '#lib/server/logger.js';
import { pushSubscriptions } from '#lib/server/push/index.js';
import { createAuthRateLimiter } from '#lib/server/rate-limiter.js';

export const authRouteActions = createAuthRouteActions({
	auth,
	logger,
	logSecret: BETTER_AUTH_SECRET,
	handleAuthFormAction,
	createAuthRateLimiter,
	postLoginRoute: POST_LOGIN_ROUTE,
	pushSubscriptions
});
