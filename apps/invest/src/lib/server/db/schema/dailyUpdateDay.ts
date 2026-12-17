import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// One row per APP_TIME_ZONE day whose Daily update has started: claimed before the run calls any
// provider, so a run cut short by a restart still counts as that day's run, and the primary key
// lets only one trigger claim a day. Rows older than 30 days are pruned on each claim.
const dailyUpdateDay = sqliteTable('daily_update_day', {
	// `YYYY-MM-DD` in APP_TIME_ZONE.
	day: text('day').primaryKey(),
	startedAt: integer('started_at', { mode: 'timestamp' }).notNull()
});

export default dailyUpdateDay;
