import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { generateId } from '../utils';
import alert from './alert';
import security from './security';
import user from './user';

// A glossary **Watchlist** entry: a Security the user is considering buying, at most one per user.
// `target_price` (optional) is in the share terms of `target_price_date`, the day it was set.
// `baseline_close` is the close when added (the newest close on or before `added_date`), on
// `baseline_date`: the base of "change since added". Both are `null` while the Security has no
// close yet; the Backfill on pick or the Daily update fills them. Prices stay as stored and are
// split-adjusted when shown. `alert_id` is the Alert "also alert me" armed, which an edit to the
// target price moves with it; `null` without one, or once that Alert is deleted.
const watchlistEntry = sqliteTable(
	'watchlist_entry',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		securityId: text('security_id')
			.notNull()
			.references(() => security.id, { onDelete: 'cascade' }),
		targetPrice: text('target_price'),
		targetPriceDate: text('target_price_date'),
		note: text('note'),
		addedDate: text('added_date').notNull(),
		baselineDate: text('baseline_date'),
		baselineClose: text('baseline_close'),
		alertId: text('alert_id').references(() => alert.id, { onDelete: 'set null' }),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		uniqueIndex('watchlist_entry_user_security_idx').on(table.userId, table.securityId),
		index('watchlist_entry_security_id_idx').on(table.securityId)
	]
);

export default watchlistEntry;
