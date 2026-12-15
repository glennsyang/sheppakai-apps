import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { DAILY_UPDATE_OUTCOMES } from '../../../daily-update';
import type { FailedSeries } from '../../market-data/types';
import { generateId } from '../utils';

// One row per Daily update: when it ran, how it ended and how many series it couldn't update, and
// for each of those which providers were tried and why each failed (`failures`, JSON). Rows older
// than 30 days are pruned by the run itself.
const dailyUpdateRun = sqliteTable('daily_update_run', {
	id: text('id').primaryKey().$defaultFn(generateId),
	startedAt: integer('started_at', { mode: 'timestamp' }).notNull(),
	finishedAt: integer('finished_at', { mode: 'timestamp' }).notNull(),
	outcome: text('outcome', { enum: DAILY_UPDATE_OUTCOMES }).notNull(),
	failedSeries: integer('failed_series').notNull(),
	failures: text('failures', { mode: 'json' }).$type<FailedSeries[]>().notNull().default([])
});

export default dailyUpdateRun;
