import { relations } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { generateId } from '../utils';
import user from './user';

/**
 * Push Subscriptions: one row per device where a Household member turned on Push
 * Notifications (ADR 0001). Written from Profile; read by the Push Sender, which deletes rows
 * the push service reports gone. The endpoint identifies the device, so it is unique.
 */
const pushSubscription = sqliteTable(
	'push_subscription',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		endpoint: text('endpoint').notNull().unique(),
		p256dh: text('p256dh').notNull(),
		auth: text('auth').notNull(),
		userAgent: text('user_agent'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [index('push_subscription_user_id_idx').on(table.userId)]
);

export const pushSubscriptionRelations = relations(pushSubscription, ({ one }) => ({
	user: one(user, {
		fields: [pushSubscription.userId],
		references: [user.id]
	})
}));

export default pushSubscription;
