import { createApiKeysLoad } from '@sheppakai/admin-ui/api-keys-load';
import { createApiKeyAdminActions, createApiKeySchema } from '@sheppakai/shared/api-key-admin';

import { API_SCOPES, scopesToPermissions } from '#lib/api-scopes.js';
import { assertAdmin, isAdminUser } from '#lib/server/actions/auth-guard.js';
import { apiKeyStore } from '#lib/server/api/api-key-store.js';
import { auth } from '#lib/server/auth.js';
import { logger } from '#lib/server/logger.js';

import type { Actions, PageServerLoad } from './$types';

// No key lasts forever here, so an empty expiry becomes 90 days.
const createSchema = createApiKeySchema(API_SCOPES, { defaultExpiresInDays: 90 });

export const load: PageServerLoad = createApiKeysLoad({
	assertAdmin,
	store: apiKeyStore,
	createSchema,
	logger
});

export const actions: Actions = createApiKeyAdminActions({
	auth,
	store: apiKeyStore,
	isAdminUser,
	logger,
	createSchema,
	toPermissions: scopesToPermissions
});
