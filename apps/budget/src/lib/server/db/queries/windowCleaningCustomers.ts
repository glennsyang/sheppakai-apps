import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm';

import type { DeletedWindowCleaningCustomer, WindowCleaningCustomer } from '#lib/types.js';

import { getDb } from '../index';
import { windowCleaningCustomer } from '../schema';
import { createQueryBuilder } from './factory';
import { adminOwnerRelation, ownerRelation } from './owner';

const baseBuilder = createQueryBuilder({
	tableName: 'windowCleaningCustomer',
	defaultRelations: { user: ownerRelation },
	defaultOrderBy: [desc(windowCleaningCustomer.name)]
});

export const windowCleaningCustomerQueries = {
	...baseBuilder,

	findAll: async (): Promise<WindowCleaningCustomer[]> => {
		return baseBuilder.findAll({
			where: isNull(windowCleaningCustomer.deletedAt)
		});
	},

	findDeleted: async (): Promise<DeletedWindowCleaningCustomer[]> => {
		const db = getDb();
		return db.query.windowCleaningCustomer.findMany({
			where: isNotNull(windowCleaningCustomer.deletedAt),
			with: { user: adminOwnerRelation },
			orderBy: [desc(windowCleaningCustomer.deletedAt)]
		});
	},

	findById: async (id: string): Promise<WindowCleaningCustomer | undefined> => {
		return baseBuilder.findFirst({
			where: and(eq(windowCleaningCustomer.id, id), isNull(windowCleaningCustomer.deletedAt))
		});
	}
};
