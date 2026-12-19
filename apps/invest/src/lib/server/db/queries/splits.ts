import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';

import type { HoldingSplit } from '../../holdings/derive';
import { getDb } from '../index';
import { security, securitySplit } from '../schema';
import { withUpdatedAt } from '../utils';
import type { SyncDb } from './transactions';

type SplitStatus = (typeof securitySplit.$inferSelect)['status'];
type SplitSource = (typeof securitySplit.$inferSelect)['source'];

const columns = {
	id: securitySplit.id,
	securityId: securitySplit.securityId,
	exDate: securitySplit.exDate,
	numerator: securitySplit.numerator,
	denominator: securitySplit.denominator,
	source: securitySplit.source,
	status: securitySplit.status
};

const withSecurity = { ...columns, ticker: security.ticker, market: security.market };

export const splitQueries = {
	/** Every applied Split, of any Security: what the derivation applies. */
	applied: (db: SyncDb): HoldingSplit[] =>
		db
			.select({
				securityId: securitySplit.securityId,
				exDate: securitySplit.exDate,
				numerator: securitySplit.numerator,
				denominator: securitySplit.denominator
			})
			.from(securitySplit)
			.where(eq(securitySplit.status, 'applied'))
			.orderBy(asc(securitySplit.exDate))
			.all(),

	/** Every applied or pending Split with its Security, by ticker then newest ex-date first. */
	forSecurities: () =>
		getDb()
			.select(withSecurity)
			.from(securitySplit)
			.innerJoin(security, eq(security.id, securitySplit.securityId))
			.where(ne(securitySplit.status, 'dismissed'))
			.orderBy(sql`${security.ticker} collate nocase`, security.market, desc(securitySplit.exDate))
			.all(),

	/** The Security's applied and pending Splits, newest ex-date first: its Security page. */
	shownForSecurity: (securityId: string) =>
		getDb()
			.select(columns)
			.from(securitySplit)
			.where(and(eq(securitySplit.securityId, securityId), ne(securitySplit.status, 'dismissed')))
			.orderBy(desc(securitySplit.exDate))
			.all(),

	/** Every Pending split with its Security, oldest ex-date first: the dashboard's cards. */
	pending: () =>
		getDb()
			.select(withSecurity)
			.from(securitySplit)
			.innerJoin(security, eq(security.id, securitySplit.securityId))
			.where(eq(securitySplit.status, 'pending'))
			.orderBy(asc(securitySplit.exDate))
			.all(),

	/** Every row of the Security, dismissed ones included. */
	forSecurity: (db: SyncDb, securityId: string) =>
		db.select(columns).from(securitySplit).where(eq(securitySplit.securityId, securityId)).all(),

	/** Whether the Security has an applied or pending Split on `exDate`, other than `exceptId`. */
	liveOn: (db: SyncDb, securityId: string, exDate: string, exceptId?: string): boolean =>
		db
			.select({ id: securitySplit.id })
			.from(securitySplit)
			.where(
				and(
					eq(securitySplit.securityId, securityId),
					eq(securitySplit.exDate, exDate),
					ne(securitySplit.status, 'dismissed'),
					exceptId === undefined ? undefined : ne(securitySplit.id, exceptId)
				)
			)
			.get() !== undefined,

	findById: (db: SyncDb, id: string) =>
		db.select(columns).from(securitySplit).where(eq(securitySplit.id, id)).get(),

	/** Inserts a Split and answers its id. */
	insert: (
		db: SyncDb,
		values: HoldingSplit & { source: SplitSource; status: SplitStatus }
	): string => db.insert(securitySplit).values(values).returning({ id: securitySplit.id }).get().id,

	update: (db: SyncDb, id: string, values: HoldingSplit): void => {
		db.update(securitySplit)
			.set(withUpdatedAt({ ...values, status: 'applied' as const }))
			.where(eq(securitySplit.id, id))
			.run();
	},

	setStatus: (db: SyncDb, id: string, status: SplitStatus): void => {
		db.update(securitySplit).set(withUpdatedAt({ status })).where(eq(securitySplit.id, id)).run();
	},

	delete: (db: SyncDb, id: string): void => {
		db.delete(securitySplit).where(eq(securitySplit.id, id)).run();
	}
};
