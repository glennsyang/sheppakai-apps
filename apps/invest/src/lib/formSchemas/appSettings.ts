import { z } from 'zod';

import { AI_ANALYSIS_PROVIDERS } from '#lib/ai-analysis.js';
import {
	type AppSettingKey,
	NUMBER_SETTING_KEYS,
	type UseDefaultField,
	useDefaultField
} from '#lib/app-setting-keys.js';
import {
	EARLIEST_DAILY_UPDATE_HOUR,
	formatHour,
	LATEST_DAILY_UPDATE_HOUR
} from '#lib/daily-update-time.js';
import { MARKET_DATA_PROVIDER_NAMES } from '#lib/market-data-providers.js';

const WHOLE = 'Enter a whole number of at least 1';

/**
 * A daily call limit or the cap: a whole number of at least 1, no maximum. A refine, not `.int()`:
 * superforms reads an integer field with `parseInt`, which would take "2.5" as 2.
 */
const atLeastOne = z
	.number({ error: WHOLE })
	.min(1, WHOLE)
	.refine((n) => Number.isInteger(n), WHOLE);

const HOUR = `Choose ${formatHour(EARLIEST_DAILY_UPDATE_HOUR)} or later: today’s closes aren’t posted until a couple of hours after the US close`;

/** The Daily update time: a whole hour from 6 pm to 11 pm (`APP_TIME_ZONE`). */
const dailyUpdateHour = z
	.number({ error: HOUR })
	.min(EARLIEST_DAILY_UPDATE_HOUR, HOUR)
	.max(LATEST_DAILY_UPDATE_HOUR, HOUR)
	.refine((n) => Number.isInteger(n), HOUR);

const AI_PROVIDER = 'Choose an AI analysis provider';

/**
 * Admin → Settings (glossary **App settings**). Each setting has a "Use default" box, saved as
 * null (the env value). `marketDataProviders` is the enabled providers in the order to try them;
 * the provider rules (at least one, `alphavantage` not first, an API key for each) run on save in
 * `saveAppSettings`, which has the keys, as does Claude's need for one.
 */
export const appSettingsSchema = z
	.object({
		marketDataProvidersUseDefault: z.boolean(),
		marketDataProviders: z
			.array(z.enum(MARKET_DATA_PROVIDER_NAMES))
			.refine((names) => new Set(names).size === names.length, 'List each provider once'),
		eodhdDailyCallLimitUseDefault: z.boolean(),
		eodhdDailyCallLimit: atLeastOne.optional(),
		alphaVantageDailyCallLimitUseDefault: z.boolean(),
		alphaVantageDailyCallLimit: atLeastOne.optional(),
		maxTrackedSecuritiesUseDefault: z.boolean(),
		maxTrackedSecurities: atLeastOne.optional(),
		dailyUpdateHourUseDefault: z.boolean(),
		dailyUpdateHour: dailyUpdateHour.optional(),
		aiAnalysisProviderUseDefault: z.boolean(),
		aiAnalysisProvider: z.enum(AI_ANALYSIS_PROVIDERS, { error: AI_PROVIDER }).optional()
	} satisfies Record<AppSettingKey | UseDefaultField, z.ZodType>)
	.superRefine((data, ctx) => {
		// The value is needed only when its "Use default" box is off.
		for (const key of NUMBER_SETTING_KEYS) {
			if (!data[useDefaultField(key)] && data[key] === undefined) {
				ctx.addIssue({ code: 'custom', path: [key], message: WHOLE });
			}
		}
		if (!data.dailyUpdateHourUseDefault && data.dailyUpdateHour === undefined) {
			ctx.addIssue({ code: 'custom', path: ['dailyUpdateHour'], message: HOUR });
		}
		if (!data.aiAnalysisProviderUseDefault && data.aiAnalysisProvider === undefined) {
			ctx.addIssue({ code: 'custom', path: ['aiAnalysisProvider'], message: AI_PROVIDER });
		}
	});
