import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { ALERT_DIRECTIONS, ALERT_STATES } from '../../../alerts';
import { generateId } from '../utils';
import security from './security';
import user from './user';

// A glossary **Alert**: the Security's close at or above, or at or below, `price`. `price` is in
// the share terms of `price_date` (the day it was set) and is split-adjusted when checked and
// shown. The Daily update checks an armed Alert against every close after `last_checked_date`
// and fires it on the first that meets it, recording `fired_date` and `fired_close` (raw, never
// adjusted) and `fired_at` (the start of that run, so the dashboard shows what the latest run fired).
const alert = sqliteTable(
	'alert',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		securityId: text('security_id')
			.notNull()
			.references(() => security.id, { onDelete: 'cascade' }),
		direction: text('direction', { enum: ALERT_DIRECTIONS }).notNull(),
		price: text('price').notNull(),
		priceDate: text('price_date').notNull(),
		state: text('state', { enum: ALERT_STATES }).notNull(),
		lastCheckedDate: text('last_checked_date'),
		firedDate: text('fired_date'),
		firedClose: text('fired_close'),
		firedAt: integer('fired_at', { mode: 'timestamp' }),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		index('alert_user_id_idx').on(table.userId),
		index('alert_state_idx').on(table.state, table.securityId)
	]
);

export default alert;
