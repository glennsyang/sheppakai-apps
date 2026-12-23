import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { AI_ANALYSIS_PROVIDERS } from '../../../ai-analysis';
import type { ProviderName } from '../../../market-data-providers';
import user from './user';

// The glossary **App settings**: one row (`id` 1) an admin edits on Admin → Settings. Each column
// is null until saved, and null means "use the default": the env value (which falls back to its
// built-in default), or for the Daily update time a fixed 8 pm; see `#lib/server/app-settings.ts`.
const appSettings = sqliteTable('app_settings', {
	id: integer('id').primaryKey(),
	// The enabled Market data providers, in the order to try them (JSON array).
	marketDataProviders: text('market_data_providers', { mode: 'json' }).$type<ProviderName[]>(),
	eodhdDailyCallLimit: integer('eodhd_daily_call_limit'),
	alphaVantageDailyCallLimit: integer('alpha_vantage_daily_call_limit'),
	maxTrackedSecurities: integer('max_tracked_securities'),
	// The Daily update time: a whole hour (18–23) in APP_TIME_ZONE; null is 8 pm, not an env value.
	dailyUpdateHour: integer('daily_update_hour'),
	aiAnalysisProvider: text('ai_analysis_provider', { enum: AI_ANALYSIS_PROVIDERS }),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
	updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' })
});

export default appSettings;
