import { dev } from '$app/env';
import { SENTRY_DSN } from '$app/env/public';
import { initClientSentry } from '@sheppakai/shared/sentry-client';

export const handleError = initClientSentry({
	dsn: SENTRY_DSN,
	enabled: !dev && SENTRY_DSN !== undefined,
	suppressRouterWarnings: true
});
