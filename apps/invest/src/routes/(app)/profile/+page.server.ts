import { getAuthenticatorName } from '@better-auth/passkey';
import { getBetterAuthErrorMessage } from '@sheppakai/shared/better-auth-errors';
import { createProfileActions } from '@sheppakai/shared/profile-actions';
import { createPushActions } from '@sheppakai/shared/push-actions';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import {
	changePasswordSchema,
	removePasskeySchema,
	renamePasskeySchema,
	updateProfileSchema
} from '#lib/formSchemas/index.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { handleDomainAction } from '#lib/server/actions/domain-action.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { auth } from '#lib/server/auth.js';
import { accountQueries, userQueries } from '#lib/server/db/queries/index.js';
import { sendPasswordChangedEmail } from '#lib/server/email/index.js';
import { logger } from '#lib/server/logger.js';
import { pushSender, pushSubscriptions, vapidPublicKey } from '#lib/server/push/index.js';

import type { Actions, PageServerLoad } from './$types';

interface PasskeyRow {
	id: string;
	name: string | null;
	provider: string | null;
	createdAt: Date | null;
}

async function loadPasskeys(headers: Headers, userId: string) {
	try {
		const rows = await auth.api.listPasskeys({ headers });
		const passkeys: PasskeyRow[] = rows.map((row) => ({
			id: row.id,
			name: row.name || null,
			provider: getAuthenticatorName(row.aaguid) ?? null,
			createdAt: row.createdAt ? new Date(row.createdAt) : null
		}));
		return { passkeys };
	} catch (err) {
		logger.error('Failed to load passkeys', err, { userId });
		return {
			passkeys: [] as PasskeyRow[],
			passkeysLoadError: 'Failed to load your passkeys. Please try refreshing the page.'
		};
	}
}

async function loadPushEndpoints(userId: string) {
	let pushEndpoints: string[] = [];
	if (!vapidPublicKey) return { vapidPublicKey, pushEndpoints };
	try {
		const devices = await pushSubscriptions.listByUser(userId);
		pushEndpoints = devices.map((device) => device.endpoint);
	} catch (err) {
		logger.error('Failed to load push subscriptions', err, { userId });
		return {
			vapidPublicKey,
			pushEndpoints,
			pushLoadError: 'Failed to load your notification settings. Please try refreshing the page.'
		};
	}
	return { vapidPublicKey, pushEndpoints };
}

export const load: PageServerLoad = async ({ locals, request }) => {
	const currentUser = getUser(locals);
	const passwordForm = await superValidate(zod4(changePasswordSchema));
	const passkeyData = await loadPasskeys(request.headers, currentUser.id);
	const pushData = await loadPushEndpoints(currentUser.id);

	try {
		const [fullUserData, accountData] = await Promise.all([
			userQueries.findById(currentUser.id),
			accountQueries.findByUserId(currentUser.id)
		]);

		const profileForm = await superValidate(
			{ name: fullUserData?.name || '' },
			zod4(updateProfileSchema)
		);

		return {
			user: fullUserData || currentUser,
			profileForm,
			passwordForm,
			passwordUpdatedAt: accountData?.updatedAt || null,
			...passkeyData,
			...pushData
		};
	} catch (error) {
		logger.error('Failed to load profile:', error);
		const profileForm = await superValidate(
			{ name: currentUser.name || '' },
			zod4(updateProfileSchema)
		);
		return {
			user: currentUser,
			profileForm,
			passwordForm,
			passwordUpdatedAt: null,
			...passkeyData,
			...pushData,
			loadError: 'Failed to load profile details. Please try refreshing the page.'
		};
	}
};

const profileActions = createProfileActions({
	auth,
	sendPasswordChangedEmail,
	getErrorMessage: getBetterAuthErrorMessage,
	logger
});

const pushActions = createPushActions({
	appName: 'Invest',
	store: pushSubscriptions,
	sender: pushSender,
	logger
});

export const actions: Actions = {
	...profileActions,
	...pushActions,
	renamePasskey: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(renamePasskeySchema));
		if (!form.valid) return invalidForm(form);

		return handleDomainAction(
			form,
			() =>
				auth.api.updatePasskey({
					body: { id: form.data.id, name: form.data.name },
					headers: request.headers
				}),
			{
				loggerContext: 'Failed to rename passkey',
				fallbackMessage: 'Could not rename that passkey. Please try again.',
				successMessage: 'Passkey renamed.',
				logFields: { userId: user.id }
			}
		);
	}),
	removePasskey: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(removePasskeySchema));
		if (!form.valid) return invalidForm(form);

		return handleDomainAction(
			form,
			() => auth.api.deletePasskey({ body: { id: form.data.id }, headers: request.headers }),
			{
				loggerContext: 'Failed to remove passkey',
				fallbackMessage: 'Could not remove that passkey. Please try again.',
				successMessage: 'Passkey removed.',
				logFields: { userId: user.id }
			}
		);
	})
};
