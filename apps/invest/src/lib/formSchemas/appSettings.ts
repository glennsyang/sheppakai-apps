import { z } from 'zod';

import {
	NUMBER_SETTING_KEYS,
	type NumberSettingKey,
	type UseDefaultField,
	useDefaultField
} from '#lib/app-setting-keys.js';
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

/** Each number setting's field and its "Use default" box. */
const numberFields = Object.fromEntries(
	NUMBER_SETTING_KEYS.flatMap((key) => [
		[useDefaultField(key), z.boolean()],
		[key, atLeastOne.optional()]
	])
) as { [K in NumberSettingKey as UseDefaultField<K>]: z.ZodBoolean } & {
	[K in NumberSettingKey]: z.ZodOptional<typeof atLeastOne>;
};

/**
 * Admin → Settings (glossary **App settings**). Each setting has a "Use default" box, saved as
 * null (the env value). `marketDataProviders` is the enabled providers in the order to try them;
 * the provider rules (at least one, `alphavantage` not first, an API key for each) run on save in
 * `saveAppSettings`, which has the keys.
 */
export const appSettingsSchema = z
	.object({
		marketDataProvidersUseDefault: z.boolean(),
		marketDataProviders: z
			.array(z.enum(MARKET_DATA_PROVIDER_NAMES))
			.refine((names) => new Set(names).size === names.length, 'List each provider once'),
		...numberFields
	})
	.superRefine((data, ctx) => {
		// The value is needed only when its "Use default" box is off.
		for (const key of NUMBER_SETTING_KEYS) {
			if (!data[useDefaultField(key)] && data[key] === undefined) {
				ctx.addIssue({ code: 'custom', path: [key], message: WHOLE });
			}
		}
	});

export type AppSettingsForm = z.infer<typeof appSettingsSchema>;
