import { message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { useDefaultFields } from '#lib/app-setting-keys.js';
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
import { dailyUpdateRanToday } from '#lib/server/daily-update-time.js';
import { logger } from '#lib/server/logger.js';
import { trackedSecurities } from '#lib/server/tracked-securities.js';
import { overCapWarning } from '#lib/tracked-cap-warning.js';

import type { Actions, PageServerLoad } from './$types';

// Admin → Settings: the glossary **App settings**, each saved or on "Use default" (null: the env
// value, or 8 pm for the Daily update time). A save takes effect on the next read; the Market data
// seam rebuilds on its next use.

const LOAD_FAILED = 'Failed to load the App settings. Please try refreshing the page.';
const SAVE_FAILED = 'Could not save the App settings. Please try again.';

/** The form's starting values: each field's value in effect, "Use default" where nothing is saved. */
function formValues({ saved, effective }: Pick<AppSettings, 'saved' | 'effective'>) {
	return { ...effective, ...useDefaultFields((key) => saved[key] === null) };
}

/**
 * How many Securities are tracked, for the over-cap warning; null when that can't be read, which
 * only hides the warning, never the settings or a save.
 */
function trackedCount(userId: string | undefined): number | null {
	try {
		return trackedSecurities().length;
	} catch (error) {
		logger.error('Failed to count Tracked securities:', error, { userId });
		return null;
	}
}

/**
 * Whether today's Daily update has run, so a new time takes effect tomorrow; false when the run
 * history can't be read, which only leaves out that note.
 */
function ranToday(userId: string | undefined): boolean {
	try {
		return dailyUpdateRanToday();
	} catch (error) {
		logger.error('Failed to read the Daily update runs:', error, { userId });
		return false;
	}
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
			trackedCount: trackedCount(locals.user?.id),
			dailyUpdateRanToday: ranToday(locals.user?.id)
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
			trackedCount: null,
			dailyUpdateRanToday: false,
			loadError: LOAD_FAILED
		};
	}
};

export const actions = {
	save: adminFormAction(appSettingsSchema, async (_event, form, user) => {
		const { data } = form;
		const unlessDefault = <V>(useDefault: boolean, value: V | undefined) =>
			useDefault ? null : (value ?? null);
		const values: SavedAppSettings = {
			marketDataProviders: unlessDefault(
				data.marketDataProvidersUseDefault,
				data.marketDataProviders
			),
			eodhdDailyCallLimit: unlessDefault(
				data.eodhdDailyCallLimitUseDefault,
				data.eodhdDailyCallLimit
			),
			alphaVantageDailyCallLimit: unlessDefault(
				data.alphaVantageDailyCallLimitUseDefault,
				data.alphaVantageDailyCallLimit
			),
			maxTrackedSecurities: unlessDefault(
				data.maxTrackedSecuritiesUseDefault,
				data.maxTrackedSecurities
			),
			dailyUpdateHour: unlessDefault(data.dailyUpdateHourUseDefault, data.dailyUpdateHour),
			aiAnalysisProvider: unlessDefault(data.aiAnalysisProviderUseDefault, data.aiAnalysisProvider)
		};

		let hourBefore: number | undefined;
		try {
			hourBefore = getAppSettings().effective.dailyUpdateHour;
			const result = saveAppSettings(values, user.id);
			if (!result.ok) {
				// The rule's message on the field that broke it, and as the form's banner.
				form.message = { type: 'error', text: result.reason };
				return result.field === 'marketDataProviders'
					? setError(form, 'marketDataProviders._errors', result.reason)
					: setError(form, result.field, result.reason);
			}
		} catch (error) {
			logger.error('Failed to save App settings:', error, { userId: user.id });
			return message(form, { type: 'error', text: SAVE_FAILED }, { status: 500 });
		}
		logger.info('App settings saved', { userId: user.id, ...values });

		// Saved: from here on nothing fails the save, at worst a note is left out.
		const defaults = envAppSettings().defaults;
		const hourAfter = values.dailyUpdateHour ?? defaults.dailyUpdateHour;
		const tomorrowNote =
			hourAfter !== hourBefore && ranToday(user.id)
				? ' Today’s Daily update has already run, so the new time takes effect tomorrow.'
				: '';
		const cap = values.maxTrackedSecurities ?? defaults.maxTrackedSecurities;
		const tracked = trackedCount(user.id);
		if (tracked !== null && tracked > cap) {
			return message(form, {
				type: 'warning',
				text: `Settings saved.${tomorrowNote} ${overCapWarning(tracked, cap)}`
			});
		}
		return message(form, { type: 'success', text: `Settings saved.${tomorrowNote}` });
	})
} satisfies Actions;
