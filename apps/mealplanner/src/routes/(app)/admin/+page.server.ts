import { FLY_APP_NAME } from '$app/env/private';
import { createAdminUserActions, listAdminUsers } from '@sheppakai/shared/admin-user-actions';
import { createUserSchema } from '@sheppakai/shared/admin-user-schemas';
import { isEmailAllowed } from '@sheppakai/shared/auth-allowlist';
import { isHttpError } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { assertAdmin, isAdminUser, isEnvAdmin } from '#lib/server/actions/auth-guard.js';
import { apiKeyStore } from '#lib/server/api/api-key-store.js';
import { allowedEmails, auth } from '#lib/server/auth/index.js';
import { sendWelcome } from '#lib/server/auth/welcome.js';
import { logger } from '#lib/server/logger.js';
import { sendAuthAlerts } from '#lib/server/notifications/index.js';

import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, locals }) => {
	// Layout and page loads run in parallel, so the layout's guard isn't enough here.
	assertAdmin(locals);

	const createForm = await superValidate(zod4(createUserSchema));
	try {
		const users = (
			await listAdminUsers(auth, request.headers, {
				sortBy: 'createdAt',
				sortDirection: 'desc'
			})
		).map((user) => ({ ...user, envAdmin: isEnvAdmin(user) }));
		const allowlistedIds = users
			.filter((u) => isEmailAllowed(allowedEmails, u.email))
			.map((u) => u.id);
		return { users, allowlistedIds, createForm };
	} catch (err) {
		if (isHttpError(err)) throw err;
		logger.error('Failed to load admin user list', err);
		return {
			users: [],
			allowlistedIds: [],
			loadError: 'Failed to load users. Please try refreshing the page.',
			createForm
		};
	}
};

// A removed user's household rows survive: their creator FK is ON DELETE SET NULL.
export const actions: Actions = createAdminUserActions({
	appName: 'Meal Planner',
	auth,
	isAdminUser,
	allowedEmails,
	flyAppName: FLY_APP_NAME,
	sendWelcome,
	sendAuthAlerts,
	logger,
	disableApiKeysForUser: (userId) => apiKeyStore.disableForUser(userId)
});
