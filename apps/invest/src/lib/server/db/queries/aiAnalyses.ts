import { and, count, desc, eq, sql } from 'drizzle-orm';

import { getDb } from '../index';
import { aiAnalysis } from '../schema';

export const aiAnalysisQueries = {
	insert: (values: typeof aiAnalysis.$inferInsert) =>
		getDb().insert(aiAnalysis).values(values).returning().get(),

	/** The newest AI analysis of a Watchlist entry made on `day`. */
	latestOnDay: (watchlistEntryId: string, day: string) =>
		getDb()
			.select()
			.from(aiAnalysis)
			.where(and(eq(aiAnalysis.watchlistEntryId, watchlistEntryId), eq(aiAnalysis.day, day)))
			// `created_at` is in whole seconds; `rowid` orders two made in the same one.
			.orderBy(desc(aiAnalysis.createdAt), sql`rowid desc`)
			.limit(1)
			.get(),

	/** Those of a Watchlist entry removed since are gone, so not counted. */
	countOnDay: (userId: string, day: string): number =>
		getDb()
			.select({ made: count() })
			.from(aiAnalysis)
			.where(and(eq(aiAnalysis.userId, userId), eq(aiAnalysis.day, day)))
			.get()?.made ?? 0
};
