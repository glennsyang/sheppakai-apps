import { building } from '$app/env';
import { cronSecretEnvVar, sharedEnvVars } from '@sheppakai/shared/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

import { MARKET_DATA_PROVIDERS } from './lib/server/market-data/config';

/**
 * A whole number above zero, or `fallback` when unset. A function validator, not
 * `z.coerce.number()`, whose `unknown` input type doesn't fit SvelteKit's `string | undefined`.
 */
function positiveInt(name: string, fallback: number) {
	return (value: string | undefined): number => {
		if (value === undefined || value === '') return fallback;
		const parsed = Number(value);
		if (!Number.isInteger(parsed) || parsed < 1) {
			throw new Error(`${name} must be a whole number above 0, got "${value}"`);
		}
		return parsed;
	};
}

// `EODHD_API_KEY` is required only when `MARKET_DATA_PROVIDER=eodhd`. Each validator here sees
// only its own value, so that rule runs at startup in `src/hooks.server.ts` (`init`), through
// `resolveMarketDataConfig` in `#lib/server/market-data/config.ts`.
export const variables = defineEnvVars({
	// DATABASE_URL, BETTER_AUTH_*, BREVO_*, ADMIN_USER_IDS, ALLOWED_EMAILS, AUTH_ALERTS_URL,
	// NODE_ENV, LOG_LEVEL and APP_TIME_ZONE, with the build-time placeholder guards.
	...sharedEnvVars(building),
	// For the Daily update cron route.
	...cronSecretEnvVar(building),
	MARKET_DATA_PROVIDER: {
		description:
			'Market data provider for prices, USD/CAD and splits: fake (canned data, no network) ' +
			'or eodhd. Defaults to fake.',
		schema: z.enum(MARKET_DATA_PROVIDERS).default('fake')
	},
	EODHD_API_KEY: {
		description: 'EODHD API key. Required when MARKET_DATA_PROVIDER=eodhd, ignored otherwise.',
		schema: z
			.string()
			.optional()
			.transform((value) => value || undefined)
	},
	VAPID_PUBLIC_KEY: {
		description:
			'Web Push VAPID public key (base64url), sent to the Profile page for pushManager.subscribe. ' +
			'With VAPID_PRIVATE_KEY, turns Push Notifications (Fired Alerts) on; unset hides them. ' +
			'Generate a pair with `pnpm dlx web-push generate-vapid-keys`.',
		schema: z.string().optional()
	},
	VAPID_PRIVATE_KEY: {
		description: 'Web Push VAPID private key (base64url), paired with VAPID_PUBLIC_KEY. Secret.',
		schema: z.string().optional()
	},
	MARKET_DATA_DAILY_CALL_LIMIT: {
		description:
			'Provider calls the app allows itself per day (search and Daily update together). ' +
			'Defaults to 20, the EODHD free plan.',
		schema: positiveInt('MARKET_DATA_DAILY_CALL_LIMIT', 20)
	},
	MAX_TRACKED_SECURITIES: {
		description:
			'Most Tracked securities (held, watched or alerted) at once, so the Daily update fits ' +
			'in the daily call limit. Defaults to 6.',
		schema: positiveInt('MAX_TRACKED_SECURITIES', 6)
	},
	SENTRY_DSN: {
		description:
			'Sentry DSN, sent to the browser to initialize error tracking client-side. Not a ' +
			'secret — defaults to the project DSN so no config is required.',
		public: true,
		static: true,
		schema: z
			.url()
			.default(
				'https://55ce6165848ff01d624fda832e19805f@o4510809399492608.ingest.us.sentry.io/4512533790523392'
			)
	}
});
