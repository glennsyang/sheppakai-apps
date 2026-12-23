import * as Sentry from '@sentry/sveltekit';

import { sentryDataCollection } from './sentry-data-collection';

export function initClientSentry(options: {
	dsn: string | undefined;
	/** Pass `!dev`: local dev shares the prod DSN via .env. */
	enabled: boolean;
	/** LayerChart raises SvelteKit's history.pushState/replaceState warnings. */
	suppressRouterWarnings?: boolean;
}) {
	Sentry.init({
		dsn: options.dsn,
		enabled: options.enabled,

		tracesSampleRate: 0.2,

		dataCollection: sentryDataCollection
	});

	if (options.suppressRouterWarnings) {
		const originalWarn = console.warn;
		console.warn = function (...args: unknown[]) {
			const message = String(args[0]);
			if (message.includes('history.pushState') || message.includes('history.replaceState')) {
				return;
			}
			originalWarn.apply(console, args);
		};
	}

	return Sentry.handleErrorWithSentry();
}
