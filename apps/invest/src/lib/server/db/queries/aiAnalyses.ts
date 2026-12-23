import { and, count, desc, eq, sql } from 'drizzle-orm';

import { getDb } from '../index';
import { aiAnalysis } from '../schema';

export const aiAnalysisQueries = {
	insert: (values: typeof aiAnalysis.$inferInsert) =>
		getDb().insert(aiAnalysis).values(values).returning().get(),

	latestOnDay: (watchlistEntryId: string, day: string, model: string) =>
		getDb()
			.select()
			.from(aiAnalysis)
			.where(
				and(
					eq(aiAnalysis.watchlistEntryId, watchlistEntryId),
					eq(aiAnalysis.day, day),
					eq(aiAnalysis.model, model)
				)
			)
			// `created_at` is in whole seconds; `rowid` orders two made in the same one.
			.orderBy(desc(aiAnalysis.createdAt), sql`rowid desc`)
			.limit(1)
			.get(),

	listForEntry: (watchlistEntryId: string) =>
		getDb()
			.select()
			.from(aiAnalysis)
			.where(eq(aiAnalysis.watchlistEntryId, watchlistEntryId))
			.orderBy(desc(aiAnalysis.createdAt), sql`rowid desc`)
			.all(),

	stancesOldestFirst: (userId: string) =>
		getDb()
			.select({
				watchlistEntryId: aiAnalysis.watchlistEntryId,
				stance: aiAnalysis.stance,
				day: aiAnalysis.day,
				createdAt: aiAnalysis.createdAt
			})
			.from(aiAnalysis)
			.where(eq(aiAnalysis.userId, userId))
			.orderBy(aiAnalysis.createdAt, sql`rowid`)
			.all(),

	countOnDay: (userId: string, day: string, model: string): number =>
		getDb()
			.select({ made: count() })
			.from(aiAnalysis)
			.where(
				and(eq(aiAnalysis.userId, userId), eq(aiAnalysis.day, day), eq(aiAnalysis.model, model))
			)
			.get()?.made ?? 0
};
