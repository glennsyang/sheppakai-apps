import { and, eq, isNull, notExists, or, sql } from 'drizzle-orm';

import type { Account, AccountValues, CashStart } from '../../../accounts';
import { getDb } from '../index';
import { investmentAccount, investmentTransaction } from '../schema';
import { withUpdatedAt } from '../utils';
import type { SyncDb } from './transactions';

/** Both cash start columns are set together, or both null. */
function toCashStart(date: string | null, amount: string | null): CashStart | null {
	return date === null || amount === null ? null : { date, amount };
}

export const investmentAccountQueries = {
	/** The user's Accounts, by name (ignoring case). */
	listByUserId: (userId: string): Account[] =>
		getDb()
			.select({
				id: investmentAccount.id,
				name: investmentAccount.name,
				type: investmentAccount.type,
				baseCurrency: investmentAccount.baseCurrency,
				cashStartDate: investmentAccount.cashStartDate,
				cashStartAmount: investmentAccount.cashStartAmount
			})
			.from(investmentAccount)
			.where(eq(investmentAccount.userId, userId))
			.orderBy(sql`${investmentAccount.name} collate nocase`)
			.all()
			.map(({ cashStartDate, cashStartAmount, ...account }) => ({
				...account,
				cashStart: toCashStart(cashStartDate, cashStartAmount)
			})),

	/**
	 * The user's Account with what Cash derivation needs; `undefined` when they have no Account
	 * with that id.
	 */
	findCashAccountForUser: (db: SyncDb, userId: string, id: string) => {
		const row = db
			.select({
				id: investmentAccount.id,
				baseCurrency: investmentAccount.baseCurrency,
				cashStartDate: investmentAccount.cashStartDate,
				cashStartAmount: investmentAccount.cashStartAmount
			})
			.from(investmentAccount)
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.get();
		if (!row) return undefined;
		const { cashStartDate, cashStartAmount, ...account } = row;
		return { ...account, cashStart: toCashStart(cashStartDate, cashStartAmount) };
	},

	/** The user's Account's name; `undefined` when they have no Account with that id. */
	findNameForUser: (db: SyncDb, userId: string, id: string) =>
		db
			.select({ name: investmentAccount.name })
			.from(investmentAccount)
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.get()?.name,

	/** Inserts an Account for the user and answers its id. */
	create: async (userId: string, values: AccountValues): Promise<string> =>
		getDb()
			.insert(investmentAccount)
			.values({ ...values, userId })
			.returning({ id: investmentAccount.id })
			.get().id,

	/**
	 * Updates the user's Account: `notFound` when they have no Account with that id. A new base
	 * currency changes nothing while amounts are stored in the old one: `cashStartSet` while a cash
	 * start is set (its opening amount), else `cashTransactions` while it has a Deposit, Withdrawal
	 * or Cash correction.
	 */
	update: async (
		userId: string,
		id: string,
		values: AccountValues
	): Promise<'updated' | 'notFound' | 'cashStartSet' | 'cashTransactions'> => {
		const db = getDb();
		const mine = and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId));
		const changed = db
			.update(investmentAccount)
			.set(withUpdatedAt(values))
			.where(
				and(
					mine,
					or(
						eq(investmentAccount.baseCurrency, values.baseCurrency),
						and(
							// Cleared only when both columns are: a lone amount is still in the old currency.
							isNull(investmentAccount.cashStartDate),
							isNull(investmentAccount.cashStartAmount),
							// A Cash transaction (no Security) is in the base currency too.
							notExists(
								db
									.select({ id: investmentTransaction.id })
									.from(investmentTransaction)
									.where(
										and(
											eq(investmentTransaction.accountId, investmentAccount.id),
											isNull(investmentTransaction.securityId)
										)
									)
							)
						)
					)
				)
			)
			.run().changes;
		if (changed > 0) return 'updated';
		const found = db
			.select({
				cashStartDate: investmentAccount.cashStartDate,
				cashStartAmount: investmentAccount.cashStartAmount
			})
			.from(investmentAccount)
			.where(mine)
			.get();
		if (!found) return 'notFound';
		return found.cashStartDate === null && found.cashStartAmount === null
			? 'cashTransactions'
			: 'cashStartSet';
	},

	/**
	 * Sets (or with `null` clears) the user's Account's cash start; `false` when they have no
	 * Account with that id.
	 */
	setCashStart: async (userId: string, id: string, cashStart: CashStart | null) =>
		getDb()
			.update(investmentAccount)
			.set(
				withUpdatedAt({
					cashStartDate: cashStart?.date ?? null,
					cashStartAmount: cashStart?.amount ?? null
				})
			)
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.run().changes > 0,

	/** Deletes the user's Account; `false` when they have no Account with that id. */
	delete: async (userId: string, id: string) =>
		getDb()
			.delete(investmentAccount)
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.run().changes > 0
};
