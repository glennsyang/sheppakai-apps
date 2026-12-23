import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { type AiAnalysisSource, CONFIDENCES, STANCES } from '../../../ai-analysis';
import { generateId } from '../utils';
import user from './user';
import watchlistEntry from './watchlistEntry';

// Prices are those the analyst was sent, in the share terms of `day` (of `close_date` for
// `prompt_version` 1), so an old analysis still makes sense later.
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
