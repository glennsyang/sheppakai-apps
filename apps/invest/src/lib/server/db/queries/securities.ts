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
	list: async (): Promise<Security[]> =>
		getDb()
			.select(columns)
			.from(security)
			.orderBy(sql`${security.ticker} collate nocase`, security.market),

	all: (db: SyncDb): Security[] => db.select(columns).from(security).all(),

	listByIds: (ids: string[]): Security[] =>
		ids.length === 0
			? []
			: getDb()
					.select(columns)
					.from(security)
					.where(inArray(security.id, ids))
					.orderBy(sql`${security.ticker} collate nocase`, security.market)
					.all(),

	findById: (db: SyncDb, id: string): Security | undefined =>
		db.select(columns).from(security).where(eq(security.id, id)).get(),

	/** `{ticker, market}` is the identity (ADR 0002): picking it twice never makes a second one. */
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
