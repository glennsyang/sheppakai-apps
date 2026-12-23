import { relations } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { generateId } from '../utils';
import { user } from './auth';

export const emailNotifications = sqliteTable(
	'email_notifications',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('userId')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		notificationType: text('notification_type').notNull(),
		entityId: text('entity_id'),
		sentAt: integer('sent_at', { mode: 'timestamp' }).notNull(),
		emailSubject: text('email_subject').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		index('email_notifications_lookup_idx').on(
			table.userId,
			table.notificationType,
			table.entityId,
			table.sentAt
		)
	]
);

export const emailNotificationsRelations = relations(emailNotifications, ({ one }) => ({
	user: one(user, {
		fields: [emailNotifications.userId],
		references: [user.id]
	})
}));
