import { desc, lt } from 'drizzle-orm';

import type { DailyUpdateOutcome, DailyUpdateRun } from '../../../daily-update';
import { getDb } from '../index';
import { dailyUpdateRun } from '../schema';

export const dailyUpdateRunQueries = {
	insert: (run: {
		startedAt: Date;
		finishedAt: Date;
		outcome: DailyUpdateOutcome;
		failedSeries: number;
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

	/** Deletes the runs that started before `cutoff`. */
	pruneBefore: (cutoff: Date): void => {
		getDb().delete(dailyUpdateRun).where(lt(dailyUpdateRun.startedAt, cutoff)).run();
	}
};
