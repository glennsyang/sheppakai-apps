import { eq } from 'drizzle-orm';

import { getDb } from '../index';
import { account, user } from '../schema';

export const userQueries = {
	findById: (id: string) => getDb().query.user.findFirst({ where: eq(user.id, id) })
};

export const accountQueries = {
	findByUserId: (userId: string) =>
		getDb().query.account.findFirst({ where: eq(account.userId, userId) })
};
