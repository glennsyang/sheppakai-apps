import { FLY_APP_NAME } from '$app/env/private';
import { createAdminUserActions, listAdminUsers } from '@sheppakai/shared/admin-user-actions';
import { createApiKeyAdminActions } from '@sheppakai/shared/api-key-admin';
import { isHttpError } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { scopesToPermissions } from '#lib/api-scopes.js';
import { createUserSchema } from '#lib/schemas/admin-user.js';
import { createApiKeySchema } from '#lib/schemas/api-key.js';
import { unarchivePersonSchema } from '#lib/schemas/visits.js';
import {
	assertAdmin,
	isAdminUser,
	isEnvAdmin,
	requireAdmin
} from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { apiKeyStore } from '#lib/server/api/api-key-store.js';
import { listApiAuditEntries } from '#lib/server/api/audit-log.js';
import { allowedEmails, auth } from '#lib/server/auth.js';
import { sendWelcome } from '#lib/server/auth/welcome.js';
import { getDb } from '#lib/server/db/index.js';
import { people } from '#lib/server/db/schema/index.js';
import { withTimestampsForUpdate } from '#lib/server/db/utils.js';
import { loadArchivedMembers } from '#lib/server/group-status.js';
import { logger } from '#lib/server/logger.js';
import { sendAuthAlerts } from '#lib/server/notifications/index.js';

import type { Actions, PageServerLoad } from './$types';

// Role, ban, unban, remove, create and welcome-email actions, shared by every app.
const adminUserActions = createAdminUserActions({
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

// createApiKey / revokeApiKey, shared by the apps with an /api/v1 surface.
const apiKeyActions = createApiKeyAdminActions({
	auth,
	store: apiKeyStore,
	isAdminUser,
	logger,
	createSchema: createApiKeySchema,
	toPermissions: scopesToPermissions
});

export const load: PageServerLoad = async ({ request, locals }) => {
	// Server loads run in parallel with the layout's guard, so check here too.
	assertAdmin(locals);

	const [createApiKeyForm, createUserForm] = await Promise.all([
		superValidate(zod4(createApiKeySchema), { id: 'createApiKey' }),
		superValidate(zod4(createUserSchema), { id: 'createUser' })
	]);

	try {
		const db = getDb();

		const [users, archivedPeople, apiKeys, apiLogs] = await Promise.all([
			// Through the admin plugin, not the db, so better-auth's own admin check runs.
			listAdminUsers(auth, request.headers, { sortBy: 'createdAt', sortDirection: 'desc' }),
			loadArchivedMembers(db),
			// Every user's keys, not just the signed-in admin's, so any admin can revoke anyone's.
			apiKeyStore.listAllWithOwner(),
			listApiAuditEntries()
		]);

		return {
			users: users.map((user) => ({ ...user, envAdmin: isEnvAdmin(user) })),
			archivedPeople,
			apiKeys,
			apiLogs,
			createApiKeyForm,
			createUserForm
		};
	} catch (err) {
		// listAdminUsers maps the plugin's 401/403 to a 403.
		if (isHttpError(err)) throw err;
		logger.error('Failed to load admin dashboard data', err);
		return {
			users: [],
			archivedPeople: [],
			apiKeys: [],
			apiLogs: [],
			loadError: 'Failed to load admin dashboard data. Please try refreshing the page.',
			createApiKeyForm,
			createUserForm
		};
	}
};

export const actions = {
	...adminUserActions,

	unarchivePerson: requireAdmin(async ({ request }) => {
		const form = await superValidate(request, zod4(unarchivePersonSchema));

		if (!form.valid) {
			return invalidForm(form, 'Group member ID is required');
		}

		const { personId } = form.data;

		try {
			const db = getDb();

			await db
				.update(people)
				.set({ isArchived: false, archivedAt: null, ...withTimestampsForUpdate() })
				.where(eq(people.id, personId));

			logger.info('Person unarchived', { personId });
		} catch (err) {
			logger.error('Failed to unarchive person', err);
			return message(
				form,
				{ type: 'error', text: 'Failed to unarchive group member' },
				{ status: 500 }
			);
		}

		return message(form, { type: 'success', text: 'Group member unarchived.' });
	}),

	...apiKeyActions
} satisfies Actions;
