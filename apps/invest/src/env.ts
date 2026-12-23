import { building } from '$app/env';
import { cronSecretEnvVar, sharedEnvVars } from '@sheppakai/shared/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

import { AI_ANALYSIS_PROVIDERS } from './lib/ai-analysis';
import { MARKET_DATA_PROVIDER_NAMES } from './lib/server/market-data/config';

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

/**
 * `MARKET_DATA_PROVIDERS`: a comma-separated list of known providers, each once, in the order to
 * try them; unset or empty is `fake` only.
 */
function providerList(value: string | undefined) {
	const names = (value ?? '')
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean);
	if (names.length === 0) return ['fake' as const];
	return names.map((name, i) => {
		const known = MARKET_DATA_PROVIDER_NAMES.find((provider) => provider === name);
		if (!known) {
			throw new Error(
				`MARKET_DATA_PROVIDERS: unknown provider "${name}" (expected ${MARKET_DATA_PROVIDER_NAMES.join(', ')})`
			);
		}
		if (names.indexOf(name) !== i) throw new Error(`MARKET_DATA_PROVIDERS lists "${name}" twice`);
		return known;
	});
}

// MARKET_DATA_PROVIDERS, the two daily call limits and MAX_TRACKED_SECURITIES are defaults for the
// App settings (`#lib/server/app-settings.ts`), which a saved value overrides. An API key is required
// only when the providers in effect include its provider, and alphavantage may not be first. Each
// validator here sees only its own value, so those rules run at startup in `src/hooks.server.ts`
// (`init`), through `resolveMarketDataConfig` in `#lib/server/market-data/config.ts`.
export const variables = defineEnvVars({
	// DATABASE_URL, BETTER_AUTH_*, BREVO_*, ADMIN_USER_IDS, ALLOWED_EMAILS, AUTH_ALERTS_URL,
	// NODE_ENV, LOG_LEVEL and APP_TIME_ZONE, with the build-time placeholder guards.
	...sharedEnvVars(building),
	// For the Daily update cron route.
	...cronSecretEnvVar(building),
	MARKET_DATA_PROVIDERS: {
		description:
			'Default for the Market data providers App setting (Admin → Settings overrides it). ' +
			'Market data providers for prices, USD/CAD, splits and search, comma-separated in the ' +
			'order to try them (splits and Backfills ask only the first): fake (canned data, no ' +
			'network), eodhd and alphavantage (never first). Defaults to fake.',
		schema: providerList
	},
	EODHD_API_KEY: {
		description:
			'EODHD API key. Required when the providers in effect include eodhd, ignored otherwise.',
		schema: z
			.string()
			.optional()
			.transform((value) => value || undefined)
	},
	ALPHA_VANTAGE_API_KEY: {
		description:
			'Alpha Vantage API key. Required when the providers in effect include alphavantage, ' +
			'ignored otherwise.',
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
	EODHD_DAILY_CALL_LIMIT: {
		description:
			'Default for the EODHD daily call limit App setting: EODHD calls the app allows itself per UTC day (search and Daily update together). ' +
			'Defaults to 20, the EODHD free plan.',
		schema: positiveInt('EODHD_DAILY_CALL_LIMIT', 20)
	},
	ALPHA_VANTAGE_DAILY_CALL_LIMIT: {
		description:
			'Default for the Alpha Vantage daily call limit App setting: Alpha Vantage calls the app allows itself per UTC day (search and Daily update ' +
			'together). Defaults to 25, the Alpha Vantage free plan.',
		schema: positiveInt('ALPHA_VANTAGE_DAILY_CALL_LIMIT', 25)
	},
	MAX_TRACKED_SECURITIES: {
		description:
			'Default for the Tracked securities cap App setting: most Tracked securities (held, watched or alerted) at once, so the Daily update fits ' +
			'in the providers’ daily call limits together. Defaults to 15.',
		schema: positiveInt('MAX_TRACKED_SECURITIES', 15)
	},
	AI_ANALYSIS_PROVIDER: {
		description:
			'Default for the AI analysis provider App setting: who answers an AI analysis of a ' +
			'Watchlist entry. off (hides Analyze), fake (a canned answer, no network) or ' +
			'claude (paid, needs ANTHROPIC_API_KEY). Defaults to fake.',
		schema: z.preprocess(
			(value) => value || undefined,
			z.enum(AI_ANALYSIS_PROVIDERS).default('fake')
		)
	},
	ANTHROPIC_API_KEY: {
		description:
			'Anthropic API key. Needed when the AI analysis provider App setting is claude ' +
			'(without it AI analysis is off), ignored otherwise.',
		schema: z
			.string()
			.optional()
			.transform((value) => value || undefined)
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
