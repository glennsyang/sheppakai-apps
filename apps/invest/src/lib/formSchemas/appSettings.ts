import { z } from 'zod';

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

/** Each number field with its "Use default" box: the value is needed only when that is off. */
const NUMBER_FIELDS = [
	['eodhdUseDefault', 'eodhdDailyCallLimit'],
	['alphaVantageUseDefault', 'alphaVantageDailyCallLimit'],
	['maxTrackedUseDefault', 'maxTrackedSecurities']
] as const;

/**
 * Admin → Settings (glossary **App settings**). Each setting has a "Use default" box, saved as
 * null (the env value). `marketDataProviders` is the enabled providers in the order to try them;
 * the provider rules (at least one, `alphavantage` not first, an API key for each) run on save in
 * `saveAppSettings`, which has the keys.
 */
export const appSettingsSchema = z
	.object({
		providersUseDefault: z.boolean(),
		marketDataProviders: z
			.array(z.enum(MARKET_DATA_PROVIDER_NAMES))
			.refine((names) => new Set(names).size === names.length, 'List each provider once'),
		eodhdUseDefault: z.boolean(),
		eodhdDailyCallLimit: atLeastOne.optional(),
		alphaVantageUseDefault: z.boolean(),
		alphaVantageDailyCallLimit: atLeastOne.optional(),
		maxTrackedUseDefault: z.boolean(),
		maxTrackedSecurities: atLeastOne.optional()
	})
	.superRefine((data, ctx) => {
		for (const [useDefault, value] of NUMBER_FIELDS) {
			if (!data[useDefault] && data[value] === undefined) {
				ctx.addIssue({ code: 'custom', path: [value], message: WHOLE });
			}
		}
	});
