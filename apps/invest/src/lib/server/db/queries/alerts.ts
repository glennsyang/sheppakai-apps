import { and, asc, desc, eq, max, sql } from 'drizzle-orm';

import type { AlertDirection } from '../../../alerts';
import { getDb } from '../index';
import { alert, dailyUpdateRun, security, user } from '../schema';
import { withUpdatedAt } from '../utils';
import type { SyncDb } from './transactions';

/** What the Daily update's alert step needs from an armed Alert. */
type ArmedAlert = {
	id: string;
	userId: string;
	securityId: string;
	direction: AlertDirection;
	price: string;
	priceDate: string;
	lastCheckedDate: string | null;
};

const armedColumns = {
	id: alert.id,
	userId: alert.userId,
	securityId: alert.securityId,
	direction: alert.direction,
	price: alert.price,
	priceDate: alert.priceDate,
	lastCheckedDate: alert.lastCheckedDate
};

const listColumns = {
	id: alert.id,
	securityId: alert.securityId,
	direction: alert.direction,
	price: alert.price,
	priceDate: alert.priceDate,
	state: alert.state,
	firedDate: alert.firedDate,
	firedClose: alert.firedClose,
	createdAt: alert.createdAt,
	ticker: security.ticker,
	market: security.market,
	name: security.name,
	currency: security.currency
};

export const alertQueries = {
	/** Every user's armed Alerts, oldest first: what the Daily update checks. */
	armed: (db: SyncDb = getDb()): ArmedAlert[] =>
		db
			.select(armedColumns)
			.from(alert)
			.where(eq(alert.state, 'armed'))
			.orderBy(asc(alert.createdAt))
			.all(),

	/** Securities with an armed Alert of any user (the Tracked securities cap counts them all). */
	armedSecurityIds: (db: SyncDb = getDb()): Set<string> =>
		new Set(
			db
				.selectDistinct({ securityId: alert.securityId })
				.from(alert)
				.where(eq(alert.state, 'armed'))
				.all()
				.map((row) => row.securityId)
		),

	findForUser: (db: SyncDb, userId: string, id: string) =>
		db
			.select({ ...armedColumns, state: alert.state, firedDate: alert.firedDate })
			.from(alert)
			.where(and(eq(alert.id, id), eq(alert.userId, userId)))
			.get(),

	/** Inserts an armed Alert and answers its id. */
	insert: (db: SyncDb, values: Omit<ArmedAlert, 'id'>): string =>
		db
			.insert(alert)
			.values({ ...values, state: 'armed' })
			.returning({ id: alert.id })
			.get().id,

	/** Moves an armed Alert to a new price, checked again from `lastCheckedDate` on. */
	reprice: (
		db: SyncDb,
		userId: string,
		id: string,
		values: { price: string; priceDate: string; lastCheckedDate: string | null }
	): void => {
		db.update(alert)
			.set(withUpdatedAt(values))
			.where(and(eq(alert.id, id), eq(alert.userId, userId), eq(alert.state, 'armed')))
			.run();
	},

	/** Records the newest close an armed Alert has been checked against. */
	setChecked: (db: SyncDb, id: string, lastCheckedDate: string): void => {
		db.update(alert).set(withUpdatedAt({ lastCheckedDate })).where(eq(alert.id, id)).run();
	},

	/** Fires an armed Alert on `firedDate`'s close (raw, as stored). */
	fire: (
		db: SyncDb,
		id: string,
		values: { firedDate: string; firedClose: string; firedAt: Date }
	): void => {
		db.update(alert)
			.set(withUpdatedAt({ ...values, state: 'fired' as const, lastCheckedDate: values.firedDate }))
			.where(eq(alert.id, id))
			.run();
	},

	/** Arms a fired Alert again, as if new: checked from `lastCheckedDate` on, fired fields cleared. */
	rearm: (db: SyncDb, userId: string, id: string, lastCheckedDate: string | null): void => {
		db.update(alert)
			.set(
				withUpdatedAt({
					state: 'armed' as const,
					lastCheckedDate,
					firedDate: null,
					firedClose: null,
					firedAt: null
				})
			)
			.where(and(eq(alert.id, id), eq(alert.userId, userId)))
			.run();
	},

	delete: (db: SyncDb, userId: string, id: string): void => {
		db.delete(alert)
			.where(and(eq(alert.id, id), eq(alert.userId, userId)))
			.run();
	},

	/** The user's Alerts with their Security: armed by ticker, then fired newest first. */
	listForUser: (userId: string) =>
		getDb()
			.select(listColumns)
			.from(alert)
			.innerJoin(security, eq(security.id, alert.securityId))
			.where(eq(alert.userId, userId))
			.orderBy(
				alert.state,
				desc(alert.firedDate),
				sql`${security.ticker} collate nocase`,
				security.market,
				asc(alert.createdAt)
			)
			.all(),

	/** The user's Alerts fired by the latest Daily update (the dashboard's cards). */
	firedAtLatestRun: (userId: string) => {
		const db = getDb();
		const latest = db
			.select({ startedAt: max(dailyUpdateRun.startedAt) })
			.from(dailyUpdateRun)
			.get();
		if (!latest?.startedAt) return [];
		return db
			.select(listColumns)
			.from(alert)
			.innerJoin(security, eq(security.id, alert.securityId))
			.where(
				and(eq(alert.userId, userId), eq(alert.state, 'fired'), eq(alert.firedAt, latest.startedAt))
			)
			.orderBy(sql`${security.ticker} collate nocase`, security.market)
			.all();
	},

	/** The email address of the user who owns Alerts, for the combined notification. */
	userEmail: (userId: string): { email: string; name: string } | undefined =>
		getDb()
			.select({ email: user.email, name: user.name })
			.from(user)
			.where(eq(user.id, userId))
			.get()
};
