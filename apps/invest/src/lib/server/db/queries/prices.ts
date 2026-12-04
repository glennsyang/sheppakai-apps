import { asc, eq, max, sql } from 'drizzle-orm';

import type { Currency } from '../../../securities';
import { getDb } from '../index';
import { fxRate, securityClose } from '../schema';

// Stored closes and FX rates: written by the Daily update and the Backfill on pick, read by pages.
// Pages never call the Market data provider for these.

/** Rows per INSERT, well inside SQLite's bound-parameter limit. */
const CHUNK = 500;

function chunks<T>(rows: T[]): T[][] {
	const result: T[][] = [];
	for (let i = 0; i < rows.length; i += CHUNK) result.push(rows.slice(i, i + CHUNK));
	return result;
}

export const priceQueries = {
	/** The date of the Security's newest stored close, or `undefined` when it has none. */
	lastCloseDate: (securityId: string): string | undefined =>
		getDb()
			.select({ date: max(securityClose.date) })
			.from(securityClose)
			.where(eq(securityClose.securityId, securityId))
			.get()?.date ?? undefined,

	/** Inserts the closes, replacing any already stored for the same date (provider corrections). */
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

	/** The Security's stored closes, oldest first. */
	closes: (securityId: string): { date: string; close: string }[] =>
		getDb()
			.select({ date: securityClose.date, close: securityClose.close })
			.from(securityClose)
			.where(eq(securityClose.securityId, securityId))
			.orderBy(asc(securityClose.date))
			.all(),

	/** The date of the newest stored rate for `currency`, or `undefined` when there is none. */
	lastFxDate: (currency: Currency): string | undefined =>
		getDb()
			.select({ date: max(fxRate.date) })
			.from(fxRate)
			.where(eq(fxRate.currency, currency))
			.get()?.date ?? undefined,

	/** Inserts the rates, replacing any already stored for the same date. */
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

	/** Every stored rate for `currency`, oldest first. */
	fxRates: (currency: Currency): { date: string; rate: string }[] =>
		getDb()
			.select({ date: fxRate.date, rate: fxRate.rate })
			.from(fxRate)
			.where(eq(fxRate.currency, currency))
			.orderBy(asc(fxRate.date))
			.all()
};
