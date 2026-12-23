import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { TRANSACTION_TYPES } from '../../../transactions';
import { generateId } from '../utils';
import investmentAccount from './investmentAccount';
import security from './security';
import user from './user';

// Amounts are decimal strings, never REAL. Holdings are derived from these rows and never stored.
const investmentTransaction = sqliteTable(
	'investment_transaction',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		// NO ACTION, not RESTRICT: checked at the end of the statement, so deleting the user cascades
		// through both tables.
		accountId: text('account_id')
			.notNull()
			.references(() => investmentAccount.id),
		// Null on a Cash transaction.
		securityId: text('security_id').references(() => security.id),
		type: text('type', { enum: TRANSACTION_TYPES }).notNull(),
		date: text('date').notNull(),
		// Breaks same-date ties; kept on edit.
		entryOrder: integer('entry_order').notNull(),
		quantity: text('quantity').notNull(),
		price: text('price').notNull(),
		commission: text('commission').notNull().default('0'),
		amount: text('amount').notNull().default('0'),
		withholdingTax: text('withholding_tax').notNull().default('0'),
		fxRate: text('fx_rate').notNull(),
		note: text('note'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		index('investment_transaction_user_id_idx').on(table.userId),
		index('investment_transaction_account_id_idx').on(table.accountId),
		index('investment_transaction_security_id_idx').on(table.securityId)
	]
);

export default investmentTransaction;
