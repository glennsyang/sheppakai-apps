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
	// Local dev shares the prod DSN via .env.
	enabled: !dev,
	tracesSampleRate: 1.0,
	// Keep restrictive: loosening it would let Sentry capture the auth session cookie.
	dataCollection: sentryDataCollection,
	// Masks reset-password tokens carried in URL paths.
	beforeSend: scrubSensitivePathsFromEvent,
	beforeSendSpan: scrubSensitivePathsFromSpan,
	// With this on, logger calls get synthetic stack traces and existing issues regroup.
	attachStacktrace: false
});

// `protectedRoutes` makes this hook, not the `(app)` layout load, the auth gate.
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

// Broken saved App settings are logged and replaced by the env values, so Admin → Settings can fix
// them; a bad env combination stops the server.
export const init: ServerInit = () => {
	if (building) return;
	const providers = marketDataProviders();
	logger.info('Market data providers', { providers: providers.map((provider) => provider.name) });
};

export const handleError = createHandleError({ logger, dev });
