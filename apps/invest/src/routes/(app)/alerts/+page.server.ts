import { superValidate, type SuperValidated } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { alertIdSchema, createAlertSchema } from '#lib/formSchemas/index.js';
import { handleAlertingWrite } from '#lib/server/actions/alerting-write.js';
import { getUser, requireAuth } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { loadSecurityPicker, securityPickerActions } from '#lib/server/actions/security-picker.js';
import { type AlertChange, alertsForUser, writeAlert } from '#lib/server/alerts.js';
import { maxTrackedSecurities } from '#lib/server/app-settings.js';
import { securityQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { Actions, PageServerLoad } from './$types';

// The glossary **Alert**s: arm one on any Security (picked here or already stored), and see the
// Armed and Fired ones, with re-arm and delete.

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const picker = await loadSecurityPicker();
	const form = await superValidate(zod4(createAlertSchema));

	try {
		return {
			...picker,
			form,
			securities: await securityQueries.list(),
			alerts: alertsForUser(user.id, todayInAppTimeZone())
		};
	} catch (error) {
		logger.error('Failed to load alerts:', error, { userId: user.id });
		return {
			...picker,
			form,
			securities: [],
			alerts: [],
			loadError: 'Failed to load your alerts. Please try refreshing the page.'
		};
	}
};

const FAILED = {
	create: 'Could not save that alert. Please try again.',
	rearm: 'Could not re-arm that alert. Please try again.',
	delete: 'Could not delete that alert. Please try again.'
};

/** `writeAlert` for the form, answered by `handleAlertingWrite`. */
function handleAlertWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	userId: string,
	change: AlertChange,
	success: string
) {
	return handleAlertingWrite(
		form,
		() =>
			writeAlert(userId, change, {
				maxTracked: maxTrackedSecurities(),
				today: todayInAppTimeZone()
			}),
		{
			success,
			failure: FAILED[change.kind],
			logContext: `Failed to ${change.kind} alert`,
			logFields: { userId }
		}
	);
}

export const actions: Actions = {
	...securityPickerActions,
	createAlert: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(createAlertSchema));
		if (!form.valid) return invalidForm(form);

		return handleAlertWrite(form, user.id, { kind: 'create', values: form.data }, 'Alert armed.');
	}),
	rearmAlert: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(alertIdSchema));
		if (!form.valid) return invalidForm(form);

		return handleAlertWrite(form, user.id, { kind: 'rearm', id: form.data.id }, 'Alert re-armed.');
	}),
	deleteAlert: requireAuth(async ({ request }, user) => {
		const form = await superValidate(request, zod4(alertIdSchema));
		if (!form.valid) return invalidForm(form);

		return handleAlertWrite(form, user.id, { kind: 'delete', id: form.data.id }, 'Alert deleted.');
	})
};
