import { and, eq, isNull, sql } from 'drizzle-orm';

import { getDb } from '../index';
import { security, watchlistEntry } from '../schema';
import { withUpdatedAt } from '../utils';
import type { SyncDb } from './transactions';

type Baseline = { baselineDate: string; baselineClose: string };

export const watchlistQueries = {
	/** Securities on any user's Watchlist (the Tracked securities cap counts them all). */
	securityIds: (db: SyncDb = getDb()): Set<string> =>
		new Set(
			db
				.selectDistinct({ securityId: watchlistEntry.securityId })
				.from(watchlistEntry)
				.all()
				.map((row) => row.securityId)
		),

	findForUser: (db: SyncDb, userId: string, id: string) =>
		db
			.select()
			.from(watchlistEntry)
			.where(and(eq(watchlistEntry.id, id), eq(watchlistEntry.userId, userId)))
			.get(),

	findBySecurity: (db: SyncDb, userId: string, securityId: string) =>
		db
			.select({ id: watchlistEntry.id })
			.from(watchlistEntry)
			.where(and(eq(watchlistEntry.userId, userId), eq(watchlistEntry.securityId, securityId)))
			.get(),

	/** Inserts an entry and answers its id. */
	insert: (
		db: SyncDb,
		values: {
			userId: string;
			securityId: string;
			targetPrice: string | null;
			targetPriceDate: string | null;
			note: string | null;
			addedDate: string;
			baselineDate: string | null;
			baselineClose: string | null;
			alertId: string | null;
		}
	): string =>
		db.insert(watchlistEntry).values(values).returning({ id: watchlistEntry.id }).get().id,

	update: (
		db: SyncDb,
		userId: string,
		id: string,
		values: { targetPrice: string | null; targetPriceDate: string | null; note: string | null }
	): void => {
		db.update(watchlistEntry)
			.set(withUpdatedAt(values))
			.where(and(eq(watchlistEntry.id, id), eq(watchlistEntry.userId, userId)))
			.run();
	},

	delete: (db: SyncDb, userId: string, id: string): void => {
		db.delete(watchlistEntry)
			.where(and(eq(watchlistEntry.id, id), eq(watchlistEntry.userId, userId)))
			.run();
	},

	/** Entries of any user still waiting for their baseline close. */
	withoutBaseline: (db: SyncDb = getDb()) =>
		db
			.select({
				id: watchlistEntry.id,
				securityId: watchlistEntry.securityId,
				addedDate: watchlistEntry.addedDate
			})
			.from(watchlistEntry)
			.where(isNull(watchlistEntry.baselineClose))
			.all(),

	setBaseline: (db: SyncDb, id: string, baseline: Baseline): void => {
		db.update(watchlistEntry).set(withUpdatedAt(baseline)).where(eq(watchlistEntry.id, id)).run();
	},

	/** The user's entries with their Security, by ticker. */
	listForUser: (userId: string) =>
		getDb()
			.select({
				id: watchlistEntry.id,
				securityId: watchlistEntry.securityId,
				targetPrice: watchlistEntry.targetPrice,
				targetPriceDate: watchlistEntry.targetPriceDate,
				note: watchlistEntry.note,
				addedDate: watchlistEntry.addedDate,
				baselineDate: watchlistEntry.baselineDate,
				baselineClose: watchlistEntry.baselineClose,
				ticker: security.ticker,
				market: security.market,
				name: security.name,
				currency: security.currency
			})
			.from(watchlistEntry)
			.innerJoin(security, eq(security.id, watchlistEntry.securityId))
			.where(eq(watchlistEntry.userId, userId))
			.orderBy(sql`${security.ticker} collate nocase`, security.market)
			.all()
};
