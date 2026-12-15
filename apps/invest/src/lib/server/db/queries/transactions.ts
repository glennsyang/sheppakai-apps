import { and, desc, eq, type SQL, sql } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type { TransactionValues } from '../../../transactions';
import type { CashTransaction } from '../../holdings/cash';
import type { HoldingTransaction } from '../../holdings/derive';
import { getDb } from '../index';
import type * as schema from '../schema';
import { investmentAccount, investmentTransaction, security } from '../schema';
import { withUpdatedAt } from '../utils';

/** The database or a transaction on it: the guarded writes run their reads and write in one. */
export type SyncDb = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

const derivationColumns = {
	id: investmentTransaction.id,
	accountId: investmentTransaction.accountId,
	securityId: investmentTransaction.securityId,
	type: investmentTransaction.type,
	date: investmentTransaction.date,
	entryOrder: investmentTransaction.entryOrder,
	quantity: investmentTransaction.quantity,
	price: investmentTransaction.price,
	commission: investmentTransaction.commission,
	amount: investmentTransaction.amount,
	fxRate: investmentTransaction.fxRate
};

/** Transactions matching `where`, with their Account and Security, newest first. */
const listWithDetails = (where: SQL | undefined) =>
	getDb()
		.select({
			...derivationColumns,
			note: investmentTransaction.note,
			withholdingTax: investmentTransaction.withholdingTax,
			accountName: investmentAccount.name,
			ticker: security.ticker,
			market: security.market,
			currency: security.currency
		})
		.from(investmentTransaction)
		.innerJoin(investmentAccount, eq(investmentAccount.id, investmentTransaction.accountId))
		.innerJoin(security, eq(security.id, investmentTransaction.securityId))
		.where(where)
		.orderBy(desc(investmentTransaction.date), desc(investmentTransaction.entryOrder));

export const transactionQueries = {
	/** The user's Transactions with their Account and Security, newest first. */
	listByUserId: (userId: string) => listWithDetails(eq(investmentTransaction.userId, userId)),

	/** The user's Transactions of one Security with their Account, newest first (its Security page). */
	listForSecurity: (userId: string, securityId: string) =>
		listWithDetails(
			and(
				eq(investmentTransaction.userId, userId),
				eq(investmentTransaction.securityId, securityId)
			)
		),

	/** What the derivation needs, for every user's Transactions (the tracked cap counts them all). */
	allForDerivation: (db: SyncDb): HoldingTransaction[] =>
		db.select(derivationColumns).from(investmentTransaction).all(),

	/** The user's Dividends with their Account and Security, newest first. */
	dividendsByUserId: (userId: string) =>
		getDb()
			.select({
				id: investmentTransaction.id,
				date: investmentTransaction.date,
				amount: investmentTransaction.amount,
				withholdingTax: investmentTransaction.withholdingTax,
				fxRate: investmentTransaction.fxRate,
				accountName: investmentAccount.name,
				ticker: security.ticker,
				market: security.market,
				currency: security.currency
			})
			.from(investmentTransaction)
			.innerJoin(investmentAccount, eq(investmentAccount.id, investmentTransaction.accountId))
			.innerJoin(security, eq(security.id, investmentTransaction.securityId))
			.where(
				and(eq(investmentTransaction.userId, userId), eq(investmentTransaction.type, 'dividend'))
			)
			.orderBy(desc(investmentTransaction.date), desc(investmentTransaction.entryOrder))
			.all(),

	/** What the derivation needs, for the user's Transactions. */
	forDerivationByUserId: (userId: string): HoldingTransaction[] =>
		getDb()
			.select(derivationColumns)
			.from(investmentTransaction)
			.where(eq(investmentTransaction.userId, userId))
			.all(),

	/** What Cash derivation needs, for the user's Transactions, with each Security's currency. */
	forCashByUserId: (userId: string): CashTransaction[] =>
		getDb()
			.select({
				accountId: investmentTransaction.accountId,
				type: investmentTransaction.type,
				date: investmentTransaction.date,
				quantity: investmentTransaction.quantity,
				price: investmentTransaction.price,
				commission: investmentTransaction.commission,
				amount: investmentTransaction.amount,
				fxRate: investmentTransaction.fxRate,
				currency: security.currency
			})
			.from(investmentTransaction)
			.innerJoin(security, eq(security.id, investmentTransaction.securityId))
			.where(eq(investmentTransaction.userId, userId))
			.all(),

	/** The user's Transaction with this id, or `undefined`. */
	findForUser: (db: SyncDb, userId: string, id: string) =>
		db
			.select(derivationColumns)
			.from(investmentTransaction)
			.where(and(eq(investmentTransaction.id, id), eq(investmentTransaction.userId, userId)))
			.get(),

	/** Whether the user's Account has any Transactions. */
	existsForAccount: async (userId: string, accountId: string) =>
		getDb()
			.select({ id: investmentTransaction.id })
			.from(investmentTransaction)
			.where(
				and(
					eq(investmentTransaction.userId, userId),
					eq(investmentTransaction.accountId, accountId)
				)
			)
			.limit(1)
			.get() !== undefined,

	/** Inserts after every Transaction the user has entered so far (same-date tie-break). */
	insert: (db: SyncDb, userId: string, values: TransactionValues) => {
		const last = db
			.select({ max: sql<number | null>`max(${investmentTransaction.entryOrder})` })
			.from(investmentTransaction)
			.where(eq(investmentTransaction.userId, userId))
			.get();
		db.insert(investmentTransaction)
			.values({ ...values, userId, entryOrder: (last?.max ?? 0) + 1 })
			.run();
	},

	/** Updates in place; the entry order is kept. */
	update: (db: SyncDb, userId: string, id: string, values: TransactionValues) => {
		db.update(investmentTransaction)
			.set(withUpdatedAt(values))
			.where(and(eq(investmentTransaction.id, id), eq(investmentTransaction.userId, userId)))
			.run();
	},

	delete: (db: SyncDb, userId: string, id: string) => {
		db.delete(investmentTransaction)
			.where(and(eq(investmentTransaction.id, id), eq(investmentTransaction.userId, userId)))
			.run();
	}
};
