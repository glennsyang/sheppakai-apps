import { and, desc, eq } from 'drizzle-orm';

import { getDb } from '../index';
import { aiAnalysis } from '../schema';

export const aiAnalysisQueries = {
	/** Saves an AI analysis and answers the row. */
	insert: (values: typeof aiAnalysis.$inferInsert) =>
		getDb().insert(aiAnalysis).values(values).returning().get(),

	/** The newest AI analysis of a Watchlist entry made on `day`. */
	latestOnDay: (watchlistEntryId: string, day: string) =>
		getDb()
			.select()
			.from(aiAnalysis)
			.where(and(eq(aiAnalysis.watchlistEntryId, watchlistEntryId), eq(aiAnalysis.day, day)))
			.orderBy(desc(aiAnalysis.createdAt))
			.limit(1)
			.get()
};
