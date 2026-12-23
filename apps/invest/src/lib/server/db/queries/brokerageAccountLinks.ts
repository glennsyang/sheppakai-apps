import { and, eq } from 'drizzle-orm';

import { brokerageAccountLink } from '../schema';
import type { SyncDb } from './transactions';

type Brokerage = (typeof brokerageAccountLink.brokerage.enumValues)[number];

export const brokerageAccountLinkQueries = {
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
