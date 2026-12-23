import { and, eq, sql } from 'drizzle-orm';

import { getDb } from '../index';
import { providerCallCount } from '../schema';

export const providerCallCountQueries = {
	used: async (provider: string, day: string): Promise<number> =>
		getDb()
			.select({ calls: providerCallCount.calls })
			.from(providerCallCount)
			.where(and(eq(providerCallCount.provider, provider), eq(providerCallCount.day, day)))
			.get()?.calls ?? 0,

	/** A single statement, so two callers can't both take the last call. */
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
