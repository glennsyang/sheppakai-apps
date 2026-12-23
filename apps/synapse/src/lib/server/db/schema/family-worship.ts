import { relations } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { generateId } from '../utils';
import { user } from './auth';

/** Active topics are ordered by `queuePosition`; an Archived Topic has none. */
export const familyWorshipTopics = sqliteTable(
	'family_worship_topics',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		description: text('description').notNull(),
		notes: text('notes'),
		scriptureReferences: text('scripture_references'),
		publicationLinks: text('publication_links'), // JSON array of { label?, url }
		queuePosition: integer('queue_position'),
		isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
		archivedAt: integer('archived_at', { mode: 'timestamp' }),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [index('family_worship_topics_user_queue_idx').on(table.userId, table.queuePosition)]
);

export const familyWorshipTopicsRelations = relations(familyWorshipTopics, ({ one }) => ({
	user: one(user, {
		fields: [familyWorshipTopics.userId],
		references: [user.id]
	})
}));

/** 0 = Sunday … 6 = Saturday. A user without a row gets Wednesday. */
export const familyWorshipSettings = sqliteTable('family_worship_settings', {
	id: text('id').primaryKey().$defaultFn(generateId),
	userId: text('user_id')
		.notNull()
		.unique()
		.references(() => user.id, { onDelete: 'cascade' }),
	usualWeekday: integer('usual_weekday').notNull().default(3),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
});

export const familyWorshipSettingsRelations = relations(familyWorshipSettings, ({ one }) => ({
	user: one(user, {
		fields: [familyWorshipSettings.userId],
		references: [user.id]
	})
}));

// NO ACTION, not RESTRICT: it is checked at the end of the statement, so deleting a user can
// cascade to their topics and weeks together.

/** `weekStart` is the week's Monday (YYYY-MM-DD, Pacific). */
export const familyWorshipPlannedWeeks = sqliteTable(
	'family_worship_planned_weeks',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		weekStart: text('week_start').notNull(),
		topicId: text('topic_id')
			.notNull()
			.references(() => familyWorshipTopics.id),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		uniqueIndex('family_worship_planned_weeks_user_week_idx').on(table.userId, table.weekStart),
		index('family_worship_planned_weeks_topic_idx').on(table.topicId)
	]
);

export const familyWorshipPlannedWeeksRelations = relations(
	familyWorshipPlannedWeeks,
	({ one }) => ({
		user: one(user, { fields: [familyWorshipPlannedWeeks.userId], references: [user.id] }),
		topic: one(familyWorshipTopics, {
			fields: [familyWorshipPlannedWeeks.topicId],
			references: [familyWorshipTopics.id]
		})
	})
);

export const familyWorshipSessions = sqliteTable(
	'family_worship_sessions',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		date: text('date').notNull(),
		weekStart: text('week_start').notNull(),
		topicId: text('topic_id')
			.notNull()
			.references(() => familyWorshipTopics.id),
		note: text('note'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		uniqueIndex('family_worship_sessions_user_week_idx').on(table.userId, table.weekStart),
		index('family_worship_sessions_user_topic_idx').on(table.userId, table.topicId)
	]
);

export const familyWorshipSessionsRelations = relations(familyWorshipSessions, ({ one }) => ({
	user: one(user, { fields: [familyWorshipSessions.userId], references: [user.id] }),
	topic: one(familyWorshipTopics, {
		fields: [familyWorshipSessions.topicId],
		references: [familyWorshipTopics.id]
	})
}));

export const familyWorshipSkippedWeeks = sqliteTable(
	'family_worship_skipped_weeks',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		weekStart: text('week_start').notNull(),
		reason: text('reason'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		uniqueIndex('family_worship_skipped_weeks_user_week_idx').on(table.userId, table.weekStart)
	]
);

export const familyWorshipSkippedWeeksRelations = relations(
	familyWorshipSkippedWeeks,
	({ one }) => ({
		user: one(user, { fields: [familyWorshipSkippedWeeks.userId], references: [user.id] })
	})
);

/**
 * `date` is inside the week. Separate from Planned Weeks so a week can be rescheduled without a
 * topic.
 */
export const familyWorshipRescheduledWeeks = sqliteTable(
	'family_worship_rescheduled_weeks',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		weekStart: text('week_start').notNull(),
		date: text('date').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		uniqueIndex('family_worship_rescheduled_weeks_user_week_idx').on(table.userId, table.weekStart)
	]
);

export const familyWorshipRescheduledWeeksRelations = relations(
	familyWorshipRescheduledWeeks,
	({ one }) => ({
		user: one(user, { fields: [familyWorshipRescheduledWeeks.userId], references: [user.id] })
	})
);
