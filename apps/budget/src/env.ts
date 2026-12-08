import { building } from '$app/env';
import { cronSecretEnvVar, sharedEnvVars } from '@sheppakai/shared/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

export const variables = defineEnvVars({
	// DATABASE_URL, BETTER_AUTH_*, BREVO_*, ADMIN_USER_IDS, ALLOWED_EMAILS, AUTH_ALERTS_URL,
	// NODE_ENV, LOG_LEVEL and APP_TIME_ZONE, with the build-time placeholder guards.
	...sharedEnvVars(building),
	...cronSecretEnvVar(building),
	VAPID_PUBLIC_KEY: {
		description:
			'Web Push VAPID public key (base64url), sent to the Profile page for pushManager.subscribe. ' +
			'With VAPID_PRIVATE_KEY, turns Push Notifications (Budget threshold alerts) on; unset hides ' +
			'them. Generate a pair with `pnpm dlx web-push generate-vapid-keys`.',
		schema: z.string().optional()
	},
	VAPID_PRIVATE_KEY: {
		description: 'Web Push VAPID private key (base64url), paired with VAPID_PUBLIC_KEY. Secret.',
		schema: z.string().optional()
	},
	RECEIPT_SCAN_PROVIDER: {
		description:
			'AI provider that reads receipt photos on the expenses page: gemini or claude. ' +
			"Scanning is off (button hidden) until the chosen provider's API key is set.",
		schema: z.enum(['gemini', 'claude']).default('gemini')
	},
	GEMINI_API_KEY: {
		description: 'Google AI Studio API key, used when RECEIPT_SCAN_PROVIDER=gemini.',
		schema: z.string().optional()
	},
	GEMINI_RECEIPT_MODEL: {
		description: 'Gemini model for receipt scanning.',
		schema: z.string().min(1).default('gemini-3-flash-preview')
	},
	ANTHROPIC_API_KEY: {
		description: 'Anthropic API key, used when RECEIPT_SCAN_PROVIDER=claude.',
		schema: z.string().optional()
	},
	CLAUDE_RECEIPT_MODEL: {
		description: 'Claude model for receipt scanning.',
		schema: z.string().min(1).default('claude-haiku-5-5')
	},
	SENTRY_DSN: {
		description:
			'Sentry DSN, sent to the browser to initialize error tracking client-side. Not a secret — defaults to the project DSN so no config is required.',
		public: true,
		static: true,
		schema: z
			.url()
			.default(
				'https://fc093590cdb84cd23c74c0af71692560@o4510809399492608.ingest.us.sentry.io/4510809402638336'
			)
	}
});
