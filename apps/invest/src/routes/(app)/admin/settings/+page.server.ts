import { message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { appSettingsSchema } from '#lib/formSchemas/index.js';
import { adminFormAction } from '#lib/server/actions/admin-guard.js';
import { assertAdmin } from '#lib/server/actions/auth-guard.js';
import {
	type AppSettings,
	envAppSettings,
	getAppSettings,
	NOTHING_SAVED,
	saveAppSettings,
	type SavedAppSettings
} from '#lib/server/app-settings.js';
import { logger } from '#lib/server/logger.js';
import { trackedSecurities } from '#lib/server/tracked-securities.js';
import { overCapWarning } from '#lib/tracked-cap-warning.js';

import type { Actions, PageServerLoad } from './$types';

// Admin → Settings: the glossary **App settings**, each saved or on "Use default" (null, the env
// value). A save takes effect on the next read; the Market data seam rebuilds on its next use.

const LOAD_FAILED = 'Failed to load the App settings. Please try refreshing the page.';
const SAVE_FAILED = 'Could not save the App settings. Please try again.';

/** The form's starting values: each field's value in effect, "Use default" where nothing is saved. */
function formValues({ saved, effective }: Pick<AppSettings, 'saved' | 'effective'>) {
	return {
		providersUseDefault: saved.marketDataProviders === null,
		marketDataProviders: effective.marketDataProviders,
		eodhdUseDefault: saved.eodhdDailyCallLimit === null,
		eodhdDailyCallLimit: effective.eodhdDailyCallLimit,
		alphaVantageUseDefault: saved.alphaVantageDailyCallLimit === null,
		alphaVantageDailyCallLimit: effective.alphaVantageDailyCallLimit,
		maxTrackedUseDefault: saved.maxTrackedSecurities === null,
		maxTrackedSecurities: effective.maxTrackedSecurities
	};
}

export const load: PageServerLoad = async ({ locals }) => {
	assertAdmin(locals);
	try {
		const settings = getAppSettings();
		return {
			form: await superValidate(formValues(settings), zod4(appSettingsSchema), { errors: false }),
			defaults: settings.defaults,
			apiKeys: settings.apiKeys,
			updatedAt: settings.updatedAt,
			updatedBy: settings.updatedBy,
			trackedCount: trackedSecurities().length
		};
	} catch (error) {
		logger.error('Failed to load App settings:', error, { userId: locals.user?.id });
		// The env values need no database, so the form still shows what each default is.
		const env = envAppSettings();
		return {
			form: await superValidate(
				formValues({ saved: NOTHING_SAVED, effective: env.defaults }),
				zod4(appSettingsSchema),
				{ errors: false }
			),
			defaults: env.defaults,
			apiKeys: env.apiKeys,
			updatedAt: null,
			updatedBy: null,
			trackedCount: 0,
			loadError: LOAD_FAILED
		};
	}
};

export const actions = {
	save: adminFormAction(appSettingsSchema, async (_event, form, user) => {
		const { data } = form;
		const values: SavedAppSettings = {
			marketDataProviders: data.providersUseDefault ? null : data.marketDataProviders,
			eodhdDailyCallLimit: data.eodhdUseDefault ? null : (data.eodhdDailyCallLimit ?? null),
			alphaVantageDailyCallLimit: data.alphaVantageUseDefault
				? null
				: (data.alphaVantageDailyCallLimit ?? null),
			maxTrackedSecurities: data.maxTrackedUseDefault ? null : (data.maxTrackedSecurities ?? null)
		};

		try {
			const result = saveAppSettings(values, user.id);
			if (!result.ok) {
				// The rule's message on the providers field, and as the form's banner.
				form.message = { type: 'error', text: result.reason };
				return setError(form, 'marketDataProviders._errors', result.reason);
			}
			logger.info('App settings saved', { userId: user.id, ...values });

			const { maxTrackedSecurities: cap } = getAppSettings().effective;
			const tracked = trackedSecurities().length;
			if (tracked > cap) {
				return message(form, {
					type: 'warning',
					text: `Settings saved. ${overCapWarning(tracked, cap)}`
				});
			}
			return message(form, { type: 'success', text: 'Settings saved.' });
		} catch (error) {
			logger.error('Failed to save App settings:', error, { userId: user.id });
			return message(form, { type: 'error', text: SAVE_FAILED }, { status: 500 });
		}
	})
} satisfies Actions;
