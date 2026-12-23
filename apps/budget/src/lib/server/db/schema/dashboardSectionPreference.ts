import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { generateId } from '../utils';
import user from './user';

const dashboardSectionPreference = sqliteTable(
	'dashboard_section_preference',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		// A row means hidden, so sections added later default to visible.
		sectionKey: text('section_key').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		uniqueIndex('dashboard_section_preference_user_section_idx').on(table.userId, table.sectionKey)
	]
);

export const dashboardSectionPreferenceRelations = relations(
	dashboardSectionPreference,
	({ one }) => ({
		user: one(user, { fields: [dashboardSectionPreference.userId], references: [user.id] })
	})
);

export default dashboardSectionPreference;
