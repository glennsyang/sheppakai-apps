import { and, asc, eq } from 'drizzle-orm';

import type { AccountType, BaseCurrency } from '../../../accounts';
import { getDb } from '../index';
import { investmentAccount } from '../schema';

type AccountValues = { name: string; type: AccountType; baseCurrency: BaseCurrency };

export const investmentAccountQueries = {
	/** The user's Accounts, by name. */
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
			.orderBy(asc(investmentAccount.name)),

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
			.set({ ...values, updatedAt: new Date() })
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.run().changes > 0,

	/** Deletes the user's Account; `false` when they have no Account with that id. */
	delete: async (userId: string, id: string) =>
		getDb()
			.delete(investmentAccount)
			.where(and(eq(investmentAccount.id, id), eq(investmentAccount.userId, userId)))
			.run().changes > 0
};
