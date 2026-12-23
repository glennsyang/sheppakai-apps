import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Claimed before the run calls any provider, so one cut short by a restart still counts; the
// primary key lets only one trigger claim a day.
const dailyUpdateDay = sqliteTable('daily_update_day', {
	day: text('day').primaryKey(),
	startedAt: integer('started_at', { mode: 'timestamp' }).notNull()
});

export default dailyUpdateDay;
