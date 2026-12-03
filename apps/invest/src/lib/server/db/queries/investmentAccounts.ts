import { and, eq, sql } from 'drizzle-orm';

import type { AccountValues } from '../../../accounts';
import { getDb } from '../index';
import { investmentAccount } from '../schema';
import { withUpdatedAt } from '../utils';
import type { SyncDb } from './transactions';

export const investmentAccountQueries = {
	/** The user's Accounts, by name (ignoring case). */
	listByUserId: (userId: string) =>
		getDb()
			.select({
				id: investmentAccount.id,
				name: investmentAccount.name,
				type: investmentAccount.type,
				baseCurrency: investmentAccount.baseCurrency
			})
			.from(investmentAccount)
			.where(eq(investmentAccount.userId, userId))
			.orderBy(sql`${investmentAccount.name} collate nocase`),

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

	/** Deletes the user's Account; `false` when they have no Account with that id. */
	delete: async (userId: string, id: string) =>
		getDb()
			.delete(investmentAccount)
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.run().changes > 0
};
