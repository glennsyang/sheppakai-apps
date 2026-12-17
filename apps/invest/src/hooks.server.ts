import { building, dev } from '$app/env';
import { SENTRY_DSN } from '$app/env/public';
import * as Sentry from '@sentry/sveltekit';
import { createHandleError, createServerHandle } from '@sheppakai/shared/server-handle';
import { type ServerInit, sequence } from '@sveltejs/kit/hooks';

import {
	scrubSensitivePathsFromEvent,
	scrubSensitivePathsFromSpan,
	sentryDataCollection
} from '#lib/sentry-data-collection.js';
import { marketDataProviders } from '#lib/server/app-settings.js';
import { allowedEmails, auth } from '#lib/server/auth.js';
import { logger } from '#lib/server/logger.js';

Sentry.init({
	dsn: SENTRY_DSN,
	// Dev gets the same project DSN (the env.ts default); keep dev errors out of the Sentry feed.
	enabled: !dev,
	tracesSampleRate: 1.0,
	// Same restrictive baseline as hooks.client.ts. Loosening it server-side would let Sentry
	// capture cookies, bodies and full headers — including the auth session cookie — which the
	// browser SDK can't reach since client JS has no access to HttpOnly cookies or
	// server-internal headers. Server-side error context is already captured explicitly by
	// createHandleError (requestId, userId, url, method, status) via the structured logger, so Sentry's own PII
	// capture isn't needed here.
	dataCollection: sentryDataCollection,
	// Masks reset-password tokens carried in URL paths; see sensitive-path.ts in @sheppakai/shared.
	beforeSend: scrubSensitivePathsFromEvent,
	beforeSendSpan: scrubSensitivePathsFromSpan,
	// logger.warn()/logger.error() report via captureMessage; without this every call would get
	// a synthetic call-site stack trace and regroup existing issues.
	attachStacktrace: false
});

// Request ID, request logging, session + allowlist re-check and security headers live in
// @sheppakai/shared/server-handle so the three apps can't drift apart. `protectedRoutes`
// makes the hook, not the `(app)` layout load, the auth gate for the whole route group.
export const handle = sequence(
	Sentry.sentryHandle(),
	createServerHandle({
		auth,
		logger,
		allowedEmails,
		dev,
		building,
		protectedRoutes: ['/(app)']
	})
);

// The provider rules, which no single env validator can check (see src/env.ts). Saved App settings
// that break them, or can't be read, are logged and replaced by the env values, so the server
// still starts and Admin → Settings can fix them; only a bad env combination throws here, which
// stops the server starting with the message in the log.
export const init: ServerInit = () => {
	if (building) return;
	const providers = marketDataProviders();
	logger.info('Market data providers', { providers: providers.map((provider) => provider.name) });
};

export const handleError = createHandleError({ logger, dev });
