import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { ALERT_DIRECTIONS, ALERT_STATES } from '../../../alerts';
import { generateId } from '../utils';
import security from './security';
import user from './user';

// `price` is in the share terms of `price_date`; `fired_close` is raw. `fired_at` is the start of
// the run that fired it.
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
