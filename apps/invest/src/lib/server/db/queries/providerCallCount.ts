import { and, eq, sql } from 'drizzle-orm';

import { getDb } from '../index';
import { providerCallCount } from '../schema';

/** The per-provider, per-UTC-day counter behind the Market data seam's local call budgets. */
export const providerCallCountQueries = {
	/** Calls made to `provider` on `day` (`YYYY-MM-DD`). */
	used: async (provider: string, day: string): Promise<number> =>
		getDb()
			.select({ calls: providerCallCount.calls })
			.from(providerCallCount)
			.where(and(eq(providerCallCount.provider, provider), eq(providerCallCount.day, day)))
			.get()?.calls ?? 0,

	/**
	 * Takes one call from `provider`'s budget for `day` in a single statement, so two callers
	 * can't both take the last call. `false` when `limit` calls were already made.
	 */
	reserve: async (provider: string, day: string, limit: number): Promise<boolean> =>
		getDb()
			.insert(providerCallCount)
			.values({ provider, day, calls: 1 })
			.onConflictDoUpdate({
				target: [providerCallCount.provider, providerCallCount.day],
				set: { calls: sql`${providerCallCount.calls} + 1` },
				setWhere: sql`${providerCallCount.calls} < ${limit}`
			})
			.run().changes > 0
};
