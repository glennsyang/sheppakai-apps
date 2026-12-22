import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { type AiAnalysisSource, CONFIDENCES, STANCES } from '../../../ai-analysis';
import { generateId } from '../utils';
import user from './user';
import watchlistEntry from './watchlistEntry';

// One row per successful **AI analysis** of a Watchlist entry; a failed run saves nothing. `day` is
// the `APP_TIME_ZONE` day it was asked for. The last columns are the prices the analyst was sent, so an
// old AI analysis still makes sense after prices move or the target is edited: `close`,
// `target_price` and `baseline_close` are in the share terms of `day` (of
// `close_date` for `prompt_version` 1), not as stored.
const aiAnalysis = sqliteTable(
	'ai_analysis',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		watchlistEntryId: text('watchlist_entry_id')
			.notNull()
			.references(() => watchlistEntry.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		stance: text('stance', { enum: STANCES }).notNull(),
		confidence: text('confidence', { enum: CONFIDENCES }).notNull(),
		summary: text('summary').notNull(),
		reasonsFor: text('reasons_for', { mode: 'json' }).$type<string[]>().notNull(),
		reasonsAgainst: text('reasons_against', { mode: 'json' }).$type<string[]>().notNull(),
		targetPriceView: text('target_price_view').notNull(),
		whatWouldChangeThis: text('what_would_change_this', { mode: 'json' })
			.$type<string[]>()
			.notNull(),
		sources: text('sources', { mode: 'json' }).$type<AiAnalysisSource[]>().notNull(),
		// Null while the Security has no close yet.
		close: text('close'),
		closeDate: text('close_date'),
		targetPrice: text('target_price'),
		baselineClose: text('baseline_close'),
		model: text('model').notNull(),
		promptVersion: integer('prompt_version').notNull()
	},
	(table) => [
		index('ai_analysis_entry_created_idx').on(table.watchlistEntryId, table.createdAt),
		index('ai_analysis_user_day_idx').on(table.userId, table.day)
	]
);

export default aiAnalysis;
