import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { generateId } from '../utils';
import investmentAccount from './investmentAccount';
import user from './user';

// Which Account a brokerage's own account id is imported into (glossary **Brokerage import**):
// stored the first time the user confirms an import from that account, reused after.
const brokerageAccountLink = sqliteTable(
	'brokerage_account_link',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		// Only `wealthsimple` so far.
		brokerage: text('brokerage', { enum: ['wealthsimple'] }).notNull(),
		externalAccountId: text('external_account_id').notNull(),
		accountId: text('account_id')
			.notNull()
			.references(() => investmentAccount.id, { onDelete: 'cascade' }),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		uniqueIndex('brokerage_account_link_external_idx').on(
			table.userId,
			table.brokerage,
			table.externalAccountId
		),
		index('brokerage_account_link_account_id_idx').on(table.accountId)
	]
);

export default brokerageAccountLink;
