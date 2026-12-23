// Separate from `auth-config` so apps without API keys never import the plugin.
import { apiKey } from '@better-auth/api-key';

export function createApiKeyPlugin() {
	return apiKey({
		references: 'user',
		storage: 'database',
		requireName: true,
		// Never let an API key stand in for a session on cookie-based routes.
		enableSessionForAPIKeys: false,
		keyExpiration: {
			minExpiresIn: 1,
			maxExpiresIn: 365
		},
		rateLimit: {
			enabled: true,
			timeWindow: 60 * 1000, // 1 minute
			maxRequests: 100
		}
	});
}
