import { desc, lt } from 'drizzle-orm';

import type { DailyUpdateOutcome, DailyUpdateRun } from '../../../daily-update';
import type { FailedSeries } from '../../market-data/types';
import { getDb } from '../index';
import { dailyUpdateRun } from '../schema';

export const dailyUpdateRunQueries = {
	insert: (run: {
		startedAt: Date;
		finishedAt: Date;
		outcome: DailyUpdateOutcome;
		failedSeries: number;
		/** Defaults to none. */
		failures?: FailedSeries[];
	}): void => {
		getDb().insert(dailyUpdateRun).values(run).run();
	},

	/** The run that finished last, or `undefined` before the first one. */
	latest: (): DailyUpdateRun | undefined =>
		getDb()
			.select({
				finishedAt: dailyUpdateRun.finishedAt,
				outcome: dailyUpdateRun.outcome,
				failedSeries: dailyUpdateRun.failedSeries
			})
			.from(dailyUpdateRun)
			.orderBy(desc(dailyUpdateRun.finishedAt))
			.limit(1)
			.get(),

	/** When the run that started last started, or `undefined` before the first one. */
	lastStartedAt: (): Date | undefined =>
		getDb()
			.select({ startedAt: dailyUpdateRun.startedAt })
			.from(dailyUpdateRun)
			.orderBy(desc(dailyUpdateRun.startedAt))
			.limit(1)
			.get()?.startedAt,

	/** Deletes the runs that started before `cutoff`. */
	pruneBefore: (cutoff: Date): void => {
		getDb().delete(dailyUpdateRun).where(lt(dailyUpdateRun.startedAt, cutoff)).run();
	}
};
