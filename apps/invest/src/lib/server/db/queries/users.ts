import { desc, eq, inArray } from 'drizzle-orm';

import { getDb } from '../index';
import { account, session, user } from '../schema';

export const userQueries = {
	findById: (id: string) => getDb().query.user.findFirst({ where: eq(user.id, id) })
};

export const accountQueries = {
	findByUserId: (userId: string) =>
		getDb().query.account.findFirst({ where: eq(account.userId, userId) })
};

export const sessionQueries = {
	/**
	 * Session summaries for the given users, newest first, in a single query. Replaces one
	 * `auth.api.listUserSessions` call per user on the admin users page. The `token` column is
	 * deliberately not selected: a session token is a bearer credential and the page only
	 * shows when and where each session was created.
	 */
	findSummariesByUserIds: async (userIds: string[]) => {
		if (userIds.length === 0) {
			return [];
		}

		return getDb()
			.select({
				id: session.id,
				userId: session.userId,
				createdAt: session.createdAt,
				expiresAt: session.expiresAt,
				ipAddress: session.ipAddress,
				userAgent: session.userAgent,
				impersonatedBy: session.impersonatedBy
			})
			.from(session)
			.where(inArray(session.userId, userIds))
			.orderBy(desc(session.createdAt));
	}
};
