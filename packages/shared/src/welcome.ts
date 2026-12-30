import { randomBytes } from 'node:crypto';

import { WELCOME_LINK_TTL_HOURS } from './admin-user-schemas';
import { RESET_PASSWORD_ROUTE, SIGN_IN_ROUTE } from './auth-routes';

// Long enough for an unread email, but short because clicking the link does not consume the token.
export const WELCOME_LINK_TTL_MS = WELCOME_LINK_TTL_HOURS * 60 * 60 * 1000;

export interface WelcomeEmailPayload {
	to: string;
	name: string;
	setPasswordUrl: string;
	signInUrl: string;
}

interface WelcomeAuth {
	$context: Promise<{
		internalAdapter: {
			createVerificationValue(data: {
				identifier: string;
				value: string;
				expiresAt: Date;
			}): Promise<unknown>;
		};
	}>;
}

interface WelcomeSenderDeps {
	auth: WelcomeAuth;
	baseUrl: string;
	sendWelcomeEmail: (payload: WelcomeEmailPayload) => Promise<void>;
}

/**
 * A standard better-auth reset-password token, so it goes through the existing verifier and page;
 * only the expiry differs. Throws if the send fails.
 */
export function createWelcomeSender({ auth, baseUrl, sendWelcomeEmail }: WelcomeSenderDeps) {
	async function createWelcomePasswordLink(userId: string): Promise<string> {
		const token = randomBytes(24).toString('base64url');
		const ctx = await auth.$context;
		await ctx.internalAdapter.createVerificationValue({
			identifier: `reset-password:${token}`,
			value: userId,
			expiresAt: new Date(Date.now() + WELCOME_LINK_TTL_MS)
		});
		return `${baseUrl}/api/auth/reset-password/${token}?callbackURL=${encodeURIComponent(RESET_PASSWORD_ROUTE)}`;
	}

	return async function sendWelcome(user: { id: string; email: string; name: string }) {
		const setPasswordUrl = await createWelcomePasswordLink(user.id);
		await sendWelcomeEmail({
			to: user.email,
			name: user.name,
			setPasswordUrl,
			signInUrl: `${baseUrl}${SIGN_IN_ROUTE}`
		});
	};
}
