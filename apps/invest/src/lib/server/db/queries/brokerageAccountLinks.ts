import { and, eq } from 'drizzle-orm';

import { brokerageAccountLink } from '../schema';
import type { SyncDb } from './transactions';

type Brokerage = (typeof brokerageAccountLink.brokerage.enumValues)[number];

export const brokerageAccountLinkQueries = {
	/** The user's links from a brokerage's account ids to their Accounts. */
	listForUser: (db: SyncDb, userId: string, brokerage: Brokerage) =>
		db
			.select({
				externalAccountId: brokerageAccountLink.externalAccountId,
				accountId: brokerageAccountLink.accountId
			})
			.from(brokerageAccountLink)
			.where(
				and(eq(brokerageAccountLink.userId, userId), eq(brokerageAccountLink.brokerage, brokerage))
			)
			.all(),

	/** Links a brokerage account id to an Account; an existing link is kept as it is. */
	insert: (
		db: SyncDb,
		userId: string,
		brokerage: Brokerage,
		link: { externalAccountId: string; accountId: string }
	) => {
		db.insert(brokerageAccountLink)
			.values({ userId, brokerage, ...link })
			.onConflictDoNothing({
				target: [
					brokerageAccountLink.userId,
					brokerageAccountLink.brokerage,
					brokerageAccountLink.externalAccountId
				]
			})
			.run();
	}
};
