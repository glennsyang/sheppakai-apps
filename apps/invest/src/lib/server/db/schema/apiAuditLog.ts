import { relations } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { generateId } from '../utils';
import user from './user';

const apiAuditLog = sqliteTable(
	'api_audit_log',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		// No FK to apiKey.id: the audit trail must survive a key being revoked.
		apiKeyId: text('api_key_id').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		method: text('method').notNull(),
		path: text('path').notNull(),
		action: text('action').notNull(),
		statusCode: integer('status_code').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [index('api_audit_log_user_created_idx').on(table.userId, table.createdAt)]
);

export const apiAuditLogRelations = relations(apiAuditLog, ({ one }) => ({
	user: one(user, { fields: [apiAuditLog.userId], references: [user.id] })
}));

export default apiAuditLog;
