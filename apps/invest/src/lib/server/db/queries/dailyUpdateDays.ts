import { desc, lt } from 'drizzle-orm';

import { getDb } from '../index';
import { dailyUpdateDay } from '../schema';

export const dailyUpdateDayQueries = {
	/**
	 * Claims `day` for a Daily update starting at `startedAt`; false when it was already claimed,
	 * which leaves the first claim as it was.
	 */
	claim: (day: string, startedAt: Date): boolean =>
		getDb().insert(dailyUpdateDay).values({ day, startedAt }).onConflictDoNothing().run()
			.changes === 1,

	/** When the latest claimed day's run started, or `undefined` before the first. */
	lastStartedAt: (): Date | undefined =>
		getDb()
			.select({ startedAt: dailyUpdateDay.startedAt })
			.from(dailyUpdateDay)
			.orderBy(desc(dailyUpdateDay.startedAt))
			.limit(1)
			.get()?.startedAt,

	/** Deletes the days claimed before `cutoff`. */
	pruneBefore: (cutoff: Date): void => {
		getDb().delete(dailyUpdateDay).where(lt(dailyUpdateDay.startedAt, cutoff)).run();
	}
};
