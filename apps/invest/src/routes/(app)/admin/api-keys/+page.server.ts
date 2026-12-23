import { createApiKeyAdminActions, revokeApiKeySchema } from '@sheppakai/shared/api-key-admin';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { scopesToPermissions } from '#lib/api-scopes.js';
import { createApiKeySchema } from '#lib/formSchemas/index.js';
import { isAdminUser } from '#lib/server/actions/auth-guard.js';
import { assertAdmin } from '#lib/server/actions/auth-guard.js';
import { apiKeyStore } from '#lib/server/api/api-key-store.js';
import { auth } from '#lib/server/auth.js';
import { logger } from '#lib/server/logger.js';

import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	// Layout and page loads run in parallel, so the layout's guard isn't enough here.
	assertAdmin(locals);

	const createForm = await superValidate(zod4(createApiKeySchema), { id: 'createApiKey' });
	const revokeForm = await superValidate(zod4(revokeApiKeySchema), { id: 'revokeApiKey' });

	try {
		const apiKeys = await apiKeyStore.listAllWithOwner();
		return { apiKeys, createForm, revokeForm };
	} catch (error) {
		logger.error('Failed to load API keys', error);
		return {
			apiKeys: [],
			loadError: 'Failed to load API keys. Please try refreshing the page.',
			createForm,
			revokeForm
		};
	}
};

export const actions: Actions = createApiKeyAdminActions({
	auth,
	store: apiKeyStore,
	isAdminUser,
	logger,
	createSchema: createApiKeySchema,
	toPermissions: scopesToPermissions
});
