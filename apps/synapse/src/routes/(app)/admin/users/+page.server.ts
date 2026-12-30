import { FLY_APP_NAME } from '$app/env/private';
import { createAdminUserActions, listAdminUsers } from '@sheppakai/shared/admin-user-actions';
import { isHttpError } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { createUserSchema } from '#lib/schemas/admin-user.js';
import { assertAdmin, isAdminUser, isEnvAdmin } from '#lib/server/actions/auth-guard.js';
import { apiKeyStore } from '#lib/server/api/api-key-store.js';
import { allowedEmails, auth } from '#lib/server/auth.js';
import { sendWelcome } from '#lib/server/auth/welcome.js';
import { logger } from '#lib/server/logger.js';
import { sendAuthAlerts } from '#lib/server/notifications/index.js';

import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, locals }) => {
	// Layout and page loads run in parallel, so the layout's guard isn't enough here.
	assertAdmin(locals);

	const createUserForm = await superValidate(zod4(createUserSchema), { id: 'createUser' });

	try {
		// Through the admin plugin, so better-auth's own admin check runs.
		const users = await listAdminUsers(auth, request.headers, {
			sortBy: 'createdAt',
			sortDirection: 'desc'
		});

		return {
			users: users.map((user) => ({ ...user, envAdmin: isEnvAdmin(user) })),
			createUserForm
		};
	} catch (err) {
		if (isHttpError(err)) throw err;
		logger.error('Failed to load admin user list', err);
		return {
			users: [],
			loadError: 'Failed to load users. Please try refreshing the page.',
			createUserForm
		};
	}
};

export const actions: Actions = createAdminUserActions({
	appName: 'Synapse',
	auth,
	isAdminUser,
	allowedEmails,
	flyAppName: FLY_APP_NAME,
	sendWelcome,
	sendAuthAlerts,
	logger,
	disableApiKeysForUser: (userId) => apiKeyStore.disableForUser(userId)
});
