import { desc, lt } from 'drizzle-orm';

import { getDb } from '../index';
import { dailyUpdateDay } from '../schema';

export const dailyUpdateDayQueries = {
	/** `false` when the day was already claimed; the first claim stands. */
	claim: (day: string, startedAt: Date): boolean =>
		getDb().insert(dailyUpdateDay).values({ day, startedAt }).onConflictDoNothing().run()
			.changes === 1,

	lastStartedAt: (): Date | undefined =>
		getDb()
			.select({ startedAt: dailyUpdateDay.startedAt })
			.from(dailyUpdateDay)
			.orderBy(desc(dailyUpdateDay.startedAt))
			.limit(1)
			.get()?.startedAt,

	pruneBefore: (cutoff: Date): void => {
		getDb().delete(dailyUpdateDay).where(lt(dailyUpdateDay.startedAt, cutoff)).run();
	}
};
