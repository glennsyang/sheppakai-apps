import { asc, desc, eq, inArray, lte, max, sql } from 'drizzle-orm';

import type { Currency, Market } from '../../../securities';
import { getDb } from '../index';
import { fxRate, security, securityClose } from '../schema';

/** Rows per INSERT, well inside SQLite's bound-parameter limit. */
const CHUNK = 500;

function chunks<T>(rows: T[]): T[][] {
	const result: T[][] = [];
	for (let i = 0; i < rows.length; i += CHUNK) result.push(rows.slice(i, i + CHUNK));
	return result;
}

export const priceQueries = {
	lastCloseDate: (securityId: string): string | undefined =>
		getDb()
			.select({ date: max(securityClose.date) })
			.from(securityClose)
			.where(eq(securityClose.securityId, securityId))
			.get()?.date ?? undefined,

	/** Replaces any close stored for the same date (provider corrections). */
	upsertCloses: (securityId: string, closes: { date: string; close: string }[]): void => {
		getDb().transaction((db) => {
			for (const rows of chunks(closes)) {
				db.insert(securityClose)
					.values(rows.map((row) => ({ securityId, ...row })))
					.onConflictDoUpdate({
						target: [securityClose.securityId, securityClose.date],
						set: { close: sql`excluded.close` }
					})
					.run();
			}
		});
	},

	closes: (securityId: string): { date: string; close: string }[] =>
		getDb()
			.select({ date: securityClose.date, close: securityClose.close })
			.from(securityClose)
			.where(eq(securityClose.securityId, securityId))
			.orderBy(asc(securityClose.date))
			.all(),

	closesFor: (securityIds: string[]): Map<string, { date: string; close: string }[]> => {
		const result = new Map(securityIds.map((id) => [id, [] as { date: string; close: string }[]]));
		if (securityIds.length === 0) return result;
		const rows = getDb()
			.select({
				securityId: securityClose.securityId,
				date: securityClose.date,
				close: securityClose.close
			})
			.from(securityClose)
			.where(inArray(securityClose.securityId, securityIds))
			.orderBy(asc(securityClose.securityId), asc(securityClose.date))
			.all();
		for (const { securityId, ...close } of rows) result.get(securityId)?.push(close);
		return result;
	},

	recentCloses: (securityIds: string[]): Map<string, { date: string; close: string }[]> => {
		const result = new Map(securityIds.map((id) => [id, [] as { date: string; close: string }[]]));
		if (securityIds.length === 0) return result;

		const ranked = getDb()
			.select({
				securityId: securityClose.securityId,
				date: securityClose.date,
				close: securityClose.close,
				rank: sql<number>`row_number() over (partition by ${securityClose.securityId} order by ${securityClose.date} desc)`.as(
					'rank'
				)
			})
			.from(securityClose)
			.where(inArray(securityClose.securityId, securityIds))
			.as('ranked');
		const rows = getDb()
			.select({ securityId: ranked.securityId, date: ranked.date, close: ranked.close })
			.from(ranked)
			.where(lte(ranked.rank, 2))
			.orderBy(asc(ranked.securityId), desc(ranked.date))
			.all();
		for (const { securityId, ...close } of rows) result.get(securityId)?.push(close);
		return result;
	},

	tradingDates: (): { latest: string | undefined; previous: string | undefined } => {
		const [latest, previous] = getDb()
			.selectDistinct({ date: securityClose.date })
			.from(securityClose)
			.orderBy(desc(securityClose.date))
			.limit(2)
			.all();
		return { latest: latest?.date, previous: previous?.date };
	},

	latestCloseDateByMarket: (): Map<Market, string> =>
		new Map(
			getDb()
				.select({ market: security.market, date: max(securityClose.date) })
				.from(securityClose)
				.innerJoin(security, eq(security.id, securityClose.securityId))
				.groupBy(security.market)
				.all()
				.flatMap((row) => (row.date === null ? [] : [[row.market, row.date] as const]))
		),

	lastFxDate: (currency: Currency): string | undefined =>
		getDb()
			.select({ date: max(fxRate.date) })
			.from(fxRate)
			.where(eq(fxRate.currency, currency))
			.get()?.date ?? undefined,

	upsertFxRates: (currency: Currency, rates: { date: string; rate: string }[]): void => {
		getDb().transaction((db) => {
			for (const rows of chunks(rates)) {
				db.insert(fxRate)
					.values(rows.map((row) => ({ currency, ...row })))
					.onConflictDoUpdate({
						target: [fxRate.currency, fxRate.date],
						set: { rate: sql`excluded.rate` }
					})
					.run();
			}
		});
	},

	fxRates: (currency: Currency): { date: string; rate: string }[] =>
		getDb()
			.select({ date: fxRate.date, rate: fxRate.rate })
			.from(fxRate)
			.where(eq(fxRate.currency, currency))
			.orderBy(asc(fxRate.date))
			.all()
};
