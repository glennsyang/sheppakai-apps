import { FLY_APP_NAME } from '$app/env/private';
import { createUsersLoad } from '@sheppakai/admin-ui/users-load';
import {
	createAdminCredentialActions,
	createAdminUserActions
} from '@sheppakai/shared/admin-user-actions';

import { assertAdmin, isAdminUser, isEnvAdmin } from '#lib/server/actions/auth-guard.js';
import { apiKeyStore } from '#lib/server/api/api-key-store.js';
import { allowedEmails, auth } from '#lib/server/auth.js';
import { sendWelcome } from '#lib/server/auth/welcome.js';
import { sendPasswordChangedEmail } from '#lib/server/email/index.js';
import { logger } from '#lib/server/logger.js';
import { sendAuthAlerts } from '#lib/server/notifications/index.js';

import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = createUsersLoad({ assertAdmin, isEnvAdmin, auth, logger });

export const actions = {
	...createAdminUserActions({
		appName: 'Sheppakai Budget',
		auth,
		isAdminUser,
		allowedEmails,
		flyAppName: FLY_APP_NAME,
		sendWelcome,
		sendAuthAlerts,
		logger,
		disableApiKeysForUser: (userId) => apiKeyStore.disableForUser(userId)
	}),
	...createAdminCredentialActions({
		appName: 'Sheppakai Budget',
		auth,
		isAdminUser,
		sendPasswordChangedEmail,
		sendAuthAlerts,
		logger
	})
} satisfies Actions;
