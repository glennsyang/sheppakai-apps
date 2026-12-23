import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { AI_ANALYSIS_PROVIDERS } from '../../../ai-analysis';
import type { ProviderName } from '../../../market-data-providers';
import user from './user';

// A single row; a null column means "use the default" (`#lib/server/app-settings.ts`).
const appSettings = sqliteTable('app_settings', {
	id: integer('id').primaryKey(),
	marketDataProviders: text('market_data_providers', { mode: 'json' }).$type<ProviderName[]>(),
	eodhdDailyCallLimit: integer('eodhd_daily_call_limit'),
	alphaVantageDailyCallLimit: integer('alpha_vantage_daily_call_limit'),
	maxTrackedSecurities: integer('max_tracked_securities'),
	// A whole hour (18–23) in APP_TIME_ZONE; null is 8 pm.
	dailyUpdateHour: integer('daily_update_hour'),
	aiAnalysisProvider: text('ai_analysis_provider', { enum: AI_ANALYSIS_PROVIDERS }),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
	updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' })
});

export default appSettings;
