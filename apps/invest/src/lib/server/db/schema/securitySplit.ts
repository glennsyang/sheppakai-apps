import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { SPLIT_SOURCES, SPLIT_STATUSES } from '../../../splits';
import { generateId } from '../utils';
import security from './security';

// From `ex_date`, `numerator` new shares for every `denominator` old ones. Never delete a provider
// Split's row: leave it `dismissed`, or the Daily update brings it back.
const securitySplit = sqliteTable(
	'security_split',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		securityId: text('security_id')
			.notNull()
			.references(() => security.id, { onDelete: 'cascade' }),
		exDate: text('ex_date').notNull(),
		numerator: text('numerator').notNull(),
		denominator: text('denominator').notNull(),
		source: text('source', { enum: SPLIT_SOURCES }).notNull(),
		status: text('status', { enum: SPLIT_STATUSES }).notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [index('security_split_security_id_idx').on(table.securityId, table.exDate)]
);

export default securitySplit;
