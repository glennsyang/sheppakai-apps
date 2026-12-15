import { and, eq, sql } from 'drizzle-orm';

import type { Account, AccountValues, CashStart } from '../../../accounts';
import { getDb } from '../index';
import { investmentAccount } from '../schema';
import { withUpdatedAt } from '../utils';
import type { SyncDb } from './transactions';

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
				// Both columns are set together, or both null.
				cashStart:
					cashStartDate === null || cashStartAmount === null
						? null
						: { date: cashStartDate, amount: cashStartAmount }
			})),

	/** The user's Account's name; `undefined` when they have no Account with that id. */
	findNameForUser: (db: SyncDb, userId: string, id: string) =>
		db
			.select({ name: investmentAccount.name })
			.from(investmentAccount)
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.get()?.name,

	create: async (userId: string, values: AccountValues) => {
		getDb()
			.insert(investmentAccount)
			.values({ ...values, userId })
			.run();
	},

	/** Updates the user's Account; `false` when they have no Account with that id. */
	update: async (userId: string, id: string, values: AccountValues) =>
		getDb()
			.update(investmentAccount)
			.set(withUpdatedAt(values))
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.run().changes > 0,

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
