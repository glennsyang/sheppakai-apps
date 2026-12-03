import { eq, sql } from 'drizzle-orm';

import { getDb } from '../index';
import { providerCallCount } from '../schema';

/** The per-UTC-day counter behind the Market data seam's local call budget. */
export const providerCallCountQueries = {
	/** Calls made on `day` (`YYYY-MM-DD`). */
	used: async (day: string): Promise<number> =>
		getDb()
			.select({ calls: providerCallCount.calls })
			.from(providerCallCount)
			.where(eq(providerCallCount.day, day))
			.get()?.calls ?? 0,

	/**
	 * Takes one call from `day`'s budget in a single statement, so two callers can't both take
	 * the last call. `false` when `limit` calls were already made.
	 */
	reserve: async (day: string, limit: number): Promise<boolean> =>
		getDb()
			.insert(providerCallCount)
			.values({ day, calls: 1 })
			.onConflictDoUpdate({
				target: providerCallCount.day,
				set: { calls: sql`${providerCallCount.calls} + 1` },
				setWhere: sql`${providerCallCount.calls} < ${limit}`
			})
			.run().changes > 0
};
