import {
	ADMIN_USER_IDS,
	ALLOWED_EMAILS,
	BETTER_AUTH_BASE_URL,
	BETTER_AUTH_SECRET,
	NODE_ENV
} from '$app/env/private';
import { getRequestEvent } from '$app/server';
import { createApiKeyPlugin } from '@sheppakai/shared/api-key-plugin';
import { parseAllowedEmails } from '@sheppakai/shared/auth-allowlist';
import { createAppAuth } from '@sheppakai/shared/auth-config';

import { logger } from '#lib/server/logger.js';

import { getDb } from './db';
import * as schema from './db/schema';
import {
	sendNewUserEmail,
	sendPasswordChangedEmail,
	sendPasskeyAddedEmail,
	sendPasswordResetEmail,
	sendVerificationEmail
} from './email';
import { sendAuthAlerts } from './notifications';

export const allowedEmails = parseAllowedEmails(ALLOWED_EMAILS);

export const auth = createAppAuth({
	appName: 'Sheppakai Invest',
	cookiePrefix: 'sheppakai_invest',
	secret: BETTER_AUTH_SECRET,
	baseURL: BETTER_AUTH_BASE_URL,
	nodeEnv: NODE_ENV,
	adminUserIds: ADMIN_USER_IDS,
	allowedEmails,
	db: getDb(),
	tables: {
		user: schema.user,
		session: schema.session,
		account: schema.account,
		verification: schema.verification,
		apikey: schema.apiKey,
		rateLimit: schema.rateLimit,
		passkey: schema.passkey
	},
	email: {
		sendPasswordResetEmail,
		sendVerificationEmail,
		sendPasswordChangedEmail,
		sendPasskeyAddedEmail,
		sendNewUserEmail
	},
	sendAuthAlerts,
	logger,
	getRequestEvent,
	plugins: [createApiKeyPlugin()]
});

// Includes the plugins' fields (`role`, `banned`, …).
export type SessionUser = typeof auth.$Infer.Session.user;
export type SessionData = typeof auth.$Infer.Session.session;
