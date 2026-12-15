import { and, eq, inArray, sql } from 'drizzle-orm';

import type { Security, SecurityValues } from '../../../securities';
import { getDb } from '../index';
import { security } from '../schema';
import type { SyncDb } from './transactions';

const columns = {
	id: security.id,
	ticker: security.ticker,
	market: security.market,
	name: security.name,
	type: security.type,
	currency: security.currency,
	isin: security.isin
};

export const securityQueries = {
	/** Every Security, by ticker then market. */
	list: async (): Promise<Security[]> =>
		getDb()
			.select(columns)
			.from(security)
			.orderBy(sql`${security.ticker} collate nocase`, security.market),

	/** Every Security, inside a write's transaction. */
	all: (db: SyncDb): Security[] => db.select(columns).from(security).all(),

	/** The Securities with these ids, by ticker then market. */
	listByIds: (ids: string[]): Security[] =>
		ids.length === 0
			? []
			: getDb()
					.select(columns)
					.from(security)
					.where(inArray(security.id, ids))
					.orderBy(sql`${security.ticker} collate nocase`, security.market)
					.all(),

	/** The Security with this id, or `undefined`. */
	findById: (db: SyncDb, id: string): Security | undefined =>
		db.select(columns).from(security).where(eq(security.id, id)).get(),

	/**
	 * The Security for `{ticker, market}`, created from `values` if there is none yet (ADR 0002:
	 * that pair is its identity, so picking it twice never makes a second one). `created` says
	 * which happened; an existing Security keeps its stored attributes.
	 */
	findOrCreate: async (
		values: SecurityValues
	): Promise<{ security: Security; created: boolean }> => {
		const db = getDb();
		const inserted = db
			.insert(security)
			.values(values)
			.onConflictDoNothing({ target: [security.ticker, security.market] })
			.returning(columns)
			.get();
		if (inserted) return { security: inserted, created: true };

		const existing = db
			.select(columns)
			.from(security)
			.where(and(eq(security.ticker, values.ticker), eq(security.market, values.market)))
			.get();
		if (!existing) throw new Error(`Security ${values.ticker}.${values.market} vanished`);
		return { security: existing, created: false };
	}
};
