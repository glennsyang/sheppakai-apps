import { z } from 'zod';

// `vite build` runs without secrets, so placeholders are accepted while building and rejected at
// runtime: a missing secret fails at startup.
export const DUMMY_ENV = {
	DATABASE_URL: 'file:///tmp/build.db',
	BETTER_AUTH_SECRET: 'build_time_dummy_secret_min_32_chars_long',
	BETTER_AUTH_BASE_URL: 'http://localhost:5173',
	BREVO_API_KEY: 'build_time_dummy_key',
	BREVO_FROM_ADDRESS: 'noreply@example.com',
	ADMIN_USER_IDS: 'dummy_admin_id',
	CRON_SECRET: 'build_time_dummy_cron_secret_min_32_chars',
	ANTHROPIC_API_KEY: 'build_time_dummy_anthropic_key',
	GEMINI_API_KEY: 'build_time_dummy_gemini_key'
} as const;

/** SvelteKit validates env when the config resolves, and CI has no `.env`. */
export const TEST_ENV = {
	DATABASE_URL: ':memory:',
	BETTER_AUTH_SECRET: 'test_secret_at_least_32_characters_long',
	BETTER_AUTH_BASE_URL: 'http://localhost:5173',
	BREVO_API_KEY: 'test_brevo_key',
	BREVO_FROM_ADDRESS: 'test@example.com',
	ADMIN_USER_IDS: 'test_admin_id',
	ALLOWED_EMAILS: 'test@example.com',
	CRON_SECRET: 'test_cron_secret_at_least_32_characters'
} as const;

export function applyTestEnv(extra: Record<string, string> = {}) {
	if (!process.env.VITEST) return;
	for (const [key, value] of Object.entries({ ...TEST_ENV, ...extra })) {
		process.env[key] ??= value;
	}
}

export function isValidTimeZone(timeZone: string): boolean {
	try {
		return new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone !== '';
	} catch {
		return false;
	}
}

/** Exported for app-only secrets; their placeholder goes in `DUMMY_ENV`. */
export function guarded<T extends z.ZodType<string>>(
	building: boolean,
	name: keyof typeof DUMMY_ENV,
	runtime: T
) {
	const dummy = DUMMY_ENV[name];
	return building
		? z.string().catch(dummy)
		: runtime.refine((value) => value !== dummy, {
				message: `${name} cannot be the build-time placeholder value`
			});
}

export function sharedEnvVars(building: boolean) {
	return {
		DATABASE_URL: {
			description: 'SQLite database file path (e.g. file://data/app.db)',
			schema: guarded(building, 'DATABASE_URL', z.string().min(1))
		},
		BETTER_AUTH_SECRET: {
			description: 'Secret key for Better Auth session signing (minimum 32 characters)',
			schema: guarded(building, 'BETTER_AUTH_SECRET', z.string().min(32))
		},
		BETTER_AUTH_BASE_URL: {
			description: 'Base URL for Better Auth callbacks and password reset redirects',
			// A real local URL that dev uses, so it isn't rejected at runtime.
			schema: building ? z.string().catch(DUMMY_ENV.BETTER_AUTH_BASE_URL) : z.url()
		},
		BREVO_API_KEY: {
			description: 'Brevo API key for sending transactional emails',
			schema: guarded(building, 'BREVO_API_KEY', z.string().min(1))
		},
		BREVO_FROM_ADDRESS: {
			description:
				'From address for outgoing transactional emails (must be a confirmed Brevo sender)',
			schema: guarded(building, 'BREVO_FROM_ADDRESS', z.email())
		},
		ADMIN_USER_IDS: {
			description:
				'Comma-separated list of user IDs bootstrapped as admins by the better-auth admin plugin',
			schema: guarded(building, 'ADMIN_USER_IDS', z.string().min(1))
		},
		ALLOWED_EMAILS: {
			description:
				'Comma-separated list of the only emails allowed to sign in (exact, case-insensitive match)',
			schema: building ? z.string().catch('') : z.string().min(1)
		},
		AUTH_ALERTS_URL: {
			description:
				'Ntfy.sh URL for authentication and security alert push notifications. Defaults to a ' +
				'non-resolving .invalid host so alerts are disabled (not sent anywhere) until set.',
			// A reserved TLD that never resolves, so an unconfigured deployment can't post alerts to a
			// live domain.
			schema: z.url().default('https://auth-alerts.invalid')
		},
		FLY_APP_NAME: {
			description:
				'Fly app name, set automatically by Fly at runtime; used in the admin allowlist hint',
			schema: z.string().optional()
		},
		NODE_ENV: {
			description: 'Application runtime environment',
			schema: z.enum(['development', 'production', 'test']).default('development')
		},
		LOG_LEVEL: {
			description:
				'Minimum log level to emit (debug, info, warn, error); defaults to debug in dev, info in prod',
			schema: z.enum(['debug', 'info', 'warn', 'error']).optional()
		},
		APP_TIME_ZONE: {
			description:
				'IANA time zone for app dates, "today" and reminder times, on the server and in the ' +
				'browser. Defaults to America/Vancouver.',
			// Dynamic, not static: static public values are inlined at `vite build`, which never sees
			// fly.toml [env].
			public: true,
			schema: z
				.string()
				.refine(isValidTimeZone, { message: 'APP_TIME_ZONE must be a valid IANA time zone' })
				.default('America/Vancouver')
		}
	};
}

/**
 * Shared with `verifyCronAuthorization`, so a secret that passes env validation also passes the
 * cron check.
 */
export const MIN_CRON_SECRET_LENGTH = 32;

export function cronSecretEnvVar(building: boolean) {
	return {
		CRON_SECRET: {
			description:
				`Bearer token for authorizing cron job requests (minimum ${MIN_CRON_SECRET_LENGTH} ` +
				'characters). Must match the GitHub Actions secret of the same name.',
			schema: guarded(building, 'CRON_SECRET', z.string().min(MIN_CRON_SECRET_LENGTH))
		}
	};
}
