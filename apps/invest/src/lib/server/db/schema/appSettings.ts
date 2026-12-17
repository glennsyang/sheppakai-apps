import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { ProviderName } from '../../../market-data-providers';
import user from './user';

// The glossary **App settings**: one row (`id` 1) an admin edits on Admin → Settings. Each column
// is null until saved, and null means "use the env value" (which falls back to its built-in
// default); see `#lib/server/app-settings.ts`.
const appSettings = sqliteTable('app_settings', {
	id: integer('id').primaryKey(),
	// The enabled Market data providers, in the order to try them (JSON array).
	marketDataProviders: text('market_data_providers', { mode: 'json' }).$type<ProviderName[]>(),
	eodhdDailyCallLimit: integer('eodhd_daily_call_limit'),
	alphaVantageDailyCallLimit: integer('alpha_vantage_daily_call_limit'),
	maxTrackedSecurities: integer('max_tracked_securities'),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
	updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' })
});

export default appSettings;
