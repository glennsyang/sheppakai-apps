import { relations } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { ACCOUNT_TYPES, BASE_CURRENCIES } from '../../../accounts';
import { generateId } from '../utils';
import user from './user';

// A glossary **Account** (TFSA, RRSP, …). Named `investment_account` because better-auth owns
// the `account` table.
const investmentAccount = sqliteTable(
	'investment_account',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		type: text('type', { enum: ACCOUNT_TYPES }).notNull(),
		baseCurrency: text('base_currency', { enum: BASE_CURRENCIES }).notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [index('investment_account_user_id_idx').on(table.userId)]
);

export const investmentAccountRelations = relations(investmentAccount, ({ one }) => ({
	user: one(user, { fields: [investmentAccount.userId], references: [user.id] })
}));

export default investmentAccount;
