import { getAuthenticatorName } from '@better-auth/passkey';
import { getBetterAuthErrorMessage } from '@sheppakai/shared/better-auth-errors';
import { createProfileActions } from '@sheppakai/shared/profile-actions';
import { createPushActions } from '@sheppakai/shared/push-actions';
import { isRedirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import {
	changePasswordSchema,
	updateDashboardGoalSettingsSchema,
	updateMorningDigestSettingsSchema,
	updateProfileSchema,
	updateVisitStatusSettingsSchema
} from '#lib/schemas/auth.js';
import { removePasskeySchema, renamePasskeySchema } from '#lib/schemas/passkeys.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { upsertSettingAction } from '#lib/server/actions/crud-helpers.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { auth } from '#lib/server/auth.js';
import { getDashboardGoalsForUser } from '#lib/server/dashboard-goal-settings.js';
import { getDb } from '#lib/server/db/index.js';
import {
	account,
	dashboardGoalSettings,
	morningDigestSettings,
	user,
	visitStatusSettings
} from '#lib/server/db/schema/index.js';
import { sendPasswordChangedEmail } from '#lib/server/email/index.js';
import { logger } from '#lib/server/logger.js';
import {
	DEFAULT_MORNING_DIGEST_SETTINGS,
	getMorningDigestSettingsForUser
} from '#lib/server/morning-digest-settings.js';
import { pushSender, pushSubscriptions, vapidPublicKey } from '#lib/server/push/index.js';
import { getVisitStatusThresholdsForUser } from '#lib/server/visit-status-settings.js';
import { DEFAULT_DASHBOARD_GOALS, normalizeDashboardGoals } from '#lib/utils/dashboard-goals.js';
import {
	convertVisitThresholdToDays,
	DEFAULT_VISIT_STATUS_THRESHOLDS,
	normalizeVisitStatusThresholds
} from '#lib/utils/visit-status.js';

import type { Actions, PageServerLoad } from './$types';

interface PasskeyRow {
	id: string;
	/** The user's label, or `null` when they never named it. */
	name: string | null;
	/** The provider from the AAGUID (e.g. "iCloud Keychain"), when known. */
	provider: string | null;
	createdAt: Date | null;
}

// A passkey-list failure only hides that section; the rest of Profile still works.
async function loadPasskeys(
	headers: Headers,
	userId: string
): Promise<{ passkeys: PasskeyRow[]; passkeysLoadError?: string }> {
	try {
		const rows = await auth.api.listPasskeys({ headers });
		return {
			passkeys: rows.map((row) => ({
				id: row.id,
				name: row.name || null,
				provider: getAuthenticatorName(row.aaguid) ?? null,
				createdAt: row.createdAt ? new Date(row.createdAt) : null
			}))
		};
	} catch (err) {
		logger.error('Failed to load passkeys', err, { userId });
		return {
			passkeys: [],
			passkeysLoadError: 'Failed to load your passkeys. Please try refreshing the page.'
		};
	}
}

export const load: PageServerLoad = async ({ locals, request }) => {
	const userId = getUser(locals).id;
	const passkeyData = await loadPasskeys(request.headers, userId);

	try {
		const db = getDb();
		const [fullUserData, accountData, visitThresholds, dashboardGoals, morningDigest, pushDevices] =
			await Promise.all([
				db.query.user.findFirst({ where: eq(user.id, userId) }),
				db.query.account.findFirst({ where: eq(account.userId, userId) }),
				getVisitStatusThresholdsForUser(userId, db),
				getDashboardGoalsForUser(userId, db),
				getMorningDigestSettingsForUser(userId, db),
				vapidPublicKey ? pushSubscriptions.listByUser(userId) : []
			]);

		// Initialize profile form with current user data
		const profileForm = await superValidate(
			{ name: fullUserData?.name || '' },
			zod4(updateProfileSchema)
		);
		const passwordForm = await superValidate(zod4(changePasswordSchema));
		const visitSettingsForm = await superValidate(
			{
				thresholdUnit: 'days',
				recentToOverdueValue: visitThresholds.recentToOverdueDays,
				overdueToCriticalValue: visitThresholds.overdueToCriticalDays
			},
			zod4(updateVisitStatusSettingsSchema)
		);
		const dashboardGoalSettingsForm = await superValidate(
			dashboardGoals,
			zod4(updateDashboardGoalSettingsSchema)
		);
		const morningDigestForm = await superValidate(
			morningDigest,
			zod4(updateMorningDigestSettingsSchema)
		);

		return {
			user: fullUserData || locals.user,
			profileForm,
			passwordForm,
			visitSettingsForm,
			visitThresholds,
			dashboardGoalSettingsForm,
			dashboardGoals,
			morningDigestForm,
			morningDigest,
			passwordUpdatedAt: accountData?.updatedAt || null,
			vapidPublicKey,
			// The page compares this device's subscription against these to show on or off.
			pushEndpoints: pushDevices.map((device) => device.endpoint),
			...passkeyData
		};
	} catch (err) {
		logger.error('Failed to load profile data', err, { userId });

		return {
			user: locals.user,
			profileForm: await superValidate(zod4(updateProfileSchema)),
			passwordForm: await superValidate(zod4(changePasswordSchema)),
			visitSettingsForm: await superValidate(zod4(updateVisitStatusSettingsSchema)),
			visitThresholds: DEFAULT_VISIT_STATUS_THRESHOLDS,
			dashboardGoalSettingsForm: await superValidate(zod4(updateDashboardGoalSettingsSchema)),
			dashboardGoals: DEFAULT_DASHBOARD_GOALS,
			morningDigestForm: await superValidate(zod4(updateMorningDigestSettingsSchema)),
			morningDigest: DEFAULT_MORNING_DIGEST_SETTINGS,
			passwordUpdatedAt: null,
			vapidPublicKey,
			pushEndpoints: [] as string[],
			...passkeyData,
			loadError: 'Failed to load profile data. Please try refreshing the page.'
		};
	}
};

// Change-name and change-password actions, shared by every app.
const profileActions = createProfileActions({
	auth,
	sendPasswordChangedEmail,
	getErrorMessage: getBetterAuthErrorMessage,
	logger
});

// Push Notifications on this device: turn on, turn off, send a test. Shared by every app.
const pushActions = createPushActions({
	appName: 'Synapse',
	store: pushSubscriptions,
	sender: pushSender,
	logger
});

// Adding a passkey runs in the browser (WebAuthn); renaming and removing one are plain
// form posts. Better Auth checks the passkey belongs to the signed-in user.
export const actions = {
	...profileActions,
	...pushActions,

	renamePasskey: requireAuth(async ({ request }, currentUser) => {
		const form = await superValidate(request, zod4(renamePasskeySchema));
		if (!form.valid) return invalidForm(form);

		try {
			await auth.api.updatePasskey({
				body: { id: form.data.id, name: form.data.name },
				headers: request.headers
			});
			return message(form, { type: 'success', text: 'Passkey renamed.' });
		} catch (error) {
			if (isRedirect(error)) throw error;
			logger.error('Failed to rename passkey', error, { userId: currentUser.id });
			return message(
				form,
				{ type: 'error', text: 'Could not rename that passkey. Please try again.' },
				{ status: 500 }
			);
		}
	}),

	removePasskey: requireAuth(async ({ request }, currentUser) => {
		const form = await superValidate(request, zod4(removePasskeySchema));
		if (!form.valid) return invalidForm(form);

		try {
			await auth.api.deletePasskey({ body: { id: form.data.id }, headers: request.headers });
			return message(form, { type: 'success', text: 'Passkey removed.' });
		} catch (error) {
			if (isRedirect(error)) throw error;
			logger.error('Failed to remove passkey', error, { userId: currentUser.id });
			return message(
				form,
				{ type: 'error', text: 'Could not remove that passkey. Please try again.' },
				{ status: 500 }
			);
		}
	}),

	updateVisitSettings: upsertSettingAction({
		schema: updateVisitStatusSettingsSchema,
		table: visitStatusSettings,
		entityName: 'Visit settings',
		verb: 'update',
		toValues: (data) =>
			normalizeVisitStatusThresholds({
				recentToOverdueDays: convertVisitThresholdToDays(
					data.recentToOverdueValue,
					data.thresholdUnit
				),
				overdueToCriticalDays: convertVisitThresholdToDays(
					data.overdueToCriticalValue,
					data.thresholdUnit
				)
			})
	}),

	updateDashboardGoalSettings: upsertSettingAction({
		schema: updateDashboardGoalSettingsSchema,
		table: dashboardGoalSettings,
		entityName: 'Dashboard goals',
		verb: 'update',
		toValues: normalizeDashboardGoals
	}),

	updateMorningDigestSettings: upsertSettingAction({
		schema: updateMorningDigestSettingsSchema,
		table: morningDigestSettings,
		entityName: 'Morning digest settings',
		verb: 'update',
		toValues: (data) => data
	})
} satisfies Actions;
