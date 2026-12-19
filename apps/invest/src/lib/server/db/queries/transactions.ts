import { and, desc, eq, gte, inArray, isNull, lte, type SQL, sql } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type { Currency, Market } from '../../../securities';
import {
	type CashTransactionType,
	isCashTransactionType,
	type SecurityTransactionType,
	type TradeType,
	type TransactionType,
	type TransactionValues
} from '../../../transactions';
import type { CashPosition, CashTransaction } from '../../holdings/cash';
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

type StoredRow = { type: TransactionType; securityId: string | null };

/** Whether a stored row is a Buy, Sell or Dividend (which always has a Security). */
function isSecurityRow<T extends StoredRow>(
	row: T
): row is T & { type: SecurityTransactionType; securityId: string } {
	return !isCashTransactionType(row.type) && row.securityId !== null;
}

/** Whether a stored row is a Deposit, Withdrawal or Cash correction (which has no Security). */
function isCashRow<T extends StoredRow>(
	row: T
): row is T & { type: CashTransactionType; securityId: null } {
	return isCashTransactionType(row.type) && row.securityId === null;
}

type ListedBase = {
	id: string;
	accountId: string;
	date: string;
	entryOrder: number;
	quantity: string;
	price: string;
	commission: string;
	amount: string;
	withholdingTax: string;
	fxRate: string;
	note: string | null;
	accountName: string;
};

type ListedSecurity = { securityId: string; ticker: string; market: Market; currency: Currency };

/**
 * A Transaction as the lists show it: a Buy or Sell, a Dividend, or a Cash transaction with no
 * Security. Checking `type` tells them apart.
 */
type ListedTransaction =
	| (ListedBase & ListedSecurity & { type: TradeType })
	| (ListedBase & ListedSecurity & { type: 'dividend' })
	| (ListedBase & {
			type: CashTransactionType;
			securityId: null;
			ticker: null;
			market: null;
			currency: null;
	  });

/** Narrows a list of Transactions; dates are inclusive. */
export type TransactionFilters = {
	id?: string | undefined;
	accountId?: string | undefined;
	securityId?: string | undefined;
	type?: TransactionType | undefined;
	startDate?: string | undefined;
	endDate?: string | undefined;
	/** The newest this many; every one when left out. */
	limit?: number | undefined;
};

/**
 * Transactions matching `where`, with their Account and Security, newest first. A Cash transaction
 * has no Security, so its `securityId`, `ticker`, `market` and `currency` are null; narrowing on
 * `type` narrows those too.
 */
const listWithDetails = async (where: SQL | undefined, limit?: number) =>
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
		.leftJoin(security, eq(security.id, investmentTransaction.securityId))
		.where(where)
		.orderBy(desc(investmentTransaction.date), desc(investmentTransaction.entryOrder))
		// SQLite reads a negative limit as none.
		.limit(limit ?? -1)
		.all()
		.flatMap(({ ticker, market, currency, ...row }): ListedTransaction[] => {
			if (isCashRow(row)) return [{ ...row, ticker: null, market: null, currency: null }];
			const { securityId, type } = row;
			if (securityId === null || ticker === null || market === null || currency === null) {
				return [];
			}
			const listed = { ...row, securityId, ticker, market, currency };
			// Two branches, so each narrows `type` to its own member of the union.
			if (type === 'buy' || type === 'sell') return [{ ...listed, type }];
			if (type === 'dividend') return [{ ...listed, type }];
			return [];
		});

/** Every Transaction matching `where`, as Cash derivation needs it. */
const cashDerivationRows = (db: SyncDb, where: SQL | undefined) =>
	db
		.select({
			id: investmentTransaction.id,
			accountId: investmentTransaction.accountId,
			type: investmentTransaction.type,
			date: investmentTransaction.date,
			entryOrder: investmentTransaction.entryOrder,
			quantity: investmentTransaction.quantity,
			price: investmentTransaction.price,
			commission: investmentTransaction.commission,
			amount: investmentTransaction.amount,
			fxRate: investmentTransaction.fxRate,
			currency: security.currency
		})
		.from(investmentTransaction)
		.leftJoin(security, eq(security.id, investmentTransaction.securityId))
		.where(where)
		.all();

export const transactionQueries = {
	/** The user's Transactions with their Account and Security, newest first. */
	listByUserId: (userId: string, filters: TransactionFilters = {}) => {
		const { id, accountId, securityId, type, startDate, endDate, limit } = filters;
		return listWithDetails(
			and(
				eq(investmentTransaction.userId, userId),
				id === undefined ? undefined : eq(investmentTransaction.id, id),
				accountId === undefined ? undefined : eq(investmentTransaction.accountId, accountId),
				securityId === undefined ? undefined : eq(investmentTransaction.securityId, securityId),
				type === undefined ? undefined : eq(investmentTransaction.type, type),
				startDate === undefined ? undefined : gte(investmentTransaction.date, startDate),
				endDate === undefined ? undefined : lte(investmentTransaction.date, endDate)
			),
			limit
		);
	},

	/** The user's Transactions of one Security with their Account, newest first (its Security page). */
	listForSecurity: (userId: string, securityId: string) =>
		listWithDetails(
			and(
				eq(investmentTransaction.userId, userId),
				eq(investmentTransaction.securityId, securityId)
			)
		),

	/**
	 * What the derivation needs, for every user's Buys, Sells and Dividends (the tracked cap counts
	 * them all).
	 */
	allForDerivation: (db: SyncDb): HoldingTransaction[] =>
		db.select(derivationColumns).from(investmentTransaction).all().filter(isSecurityRow),

	/** The user's Deposits and Withdrawals, as a Brokerage import matches rows against them. */
	depositsAndWithdrawalsByUserId: (db: SyncDb, userId: string) =>
		db
			.select({
				id: investmentTransaction.id,
				accountId: investmentTransaction.accountId,
				type: investmentTransaction.type,
				date: investmentTransaction.date,
				amount: investmentTransaction.amount
			})
			.from(investmentTransaction)
			.where(
				and(
					eq(investmentTransaction.userId, userId),
					inArray(investmentTransaction.type, ['deposit', 'withdrawal'])
				)
			)
			.all()
			.flatMap((row) => {
				const { type } = row;
				return type === 'deposit' || type === 'withdrawal' ? [{ ...row, type }] : [];
			}),

	/** The user's Dividends with their Account and Security, newest first. */
	dividendsByUserId: (userId: string) =>
		getDb()
			.select({
				id: investmentTransaction.id,
				date: investmentTransaction.date,
				amount: investmentTransaction.amount,
				withholdingTax: investmentTransaction.withholdingTax,
				fxRate: investmentTransaction.fxRate,
				accountId: investmentTransaction.accountId,
				accountName: investmentAccount.name,
				securityId: security.id,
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

	/** What the derivation needs, for the user's Buys, Sells and Dividends. */
	forDerivationByUserId: (userId: string): HoldingTransaction[] =>
		getDb()
			.select(derivationColumns)
			.from(investmentTransaction)
			.where(eq(investmentTransaction.userId, userId))
			.all()
			.filter(isSecurityRow),

	/**
	 * What Cash derivation needs, for the user's Transactions, with each Security's currency (`null`
	 * for a Cash transaction, which has none).
	 */
	forCashByUserId: (userId: string): (CashTransaction & CashPosition & { id: string })[] =>
		cashDerivationRows(getDb(), eq(investmentTransaction.userId, userId)),

	/** `forCashByUserId` for one of the user's Accounts, inside a write's transaction. */
	forCashInAccount: (db: SyncDb, userId: string, accountId: string) =>
		cashDerivationRows(
			db,
			and(eq(investmentTransaction.userId, userId), eq(investmentTransaction.accountId, accountId))
		),

	/** The user's Transaction with this id, or `undefined`. */
	findForUser: (db: SyncDb, userId: string, id: string) =>
		db
			.select({
				...derivationColumns,
				note: investmentTransaction.note,
				withholdingTax: investmentTransaction.withholdingTax
			})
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

	/** The user's Transactions with the same Account, Security, type and date as `values`. */
	sameDay: (
		db: SyncDb,
		userId: string,
		values: Pick<TransactionValues, 'accountId' | 'securityId' | 'type' | 'date'>
	) =>
		db
			.select(derivationColumns)
			.from(investmentTransaction)
			.where(
				and(
					eq(investmentTransaction.userId, userId),
					eq(investmentTransaction.accountId, values.accountId),
					values.securityId === null
						? isNull(investmentTransaction.securityId)
						: eq(investmentTransaction.securityId, values.securityId),
					eq(investmentTransaction.type, values.type),
					eq(investmentTransaction.date, values.date)
				)
			)
			.all(),

	/**
	 * Inserts after every Transaction the user has entered so far (same-date tie-break) and answers
	 * its id.
	 */
	insert: (db: SyncDb, userId: string, values: TransactionValues): string => {
		const last = db
			.select({ max: sql<number | null>`max(${investmentTransaction.entryOrder})` })
			.from(investmentTransaction)
			.where(eq(investmentTransaction.userId, userId))
			.get();
		return db
			.insert(investmentTransaction)
			.values({ ...values, userId, entryOrder: (last?.max ?? 0) + 1 })
			.returning({ id: investmentTransaction.id })
			.get().id;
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
