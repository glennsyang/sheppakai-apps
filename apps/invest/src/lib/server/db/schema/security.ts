import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { CURRENCIES, MARKETS, SECURITY_TYPES } from '../../../securities';
import { generateId } from '../utils';

const security = sqliteTable(
	'security',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		ticker: text('ticker').notNull(),
		market: text('market', { enum: MARKETS }).notNull(),
		name: text('name').notNull(),
		type: text('type', { enum: SECURITY_TYPES }).notNull(),
		currency: text('currency', { enum: CURRENCIES }).notNull(),
		isin: text('isin'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [uniqueIndex('security_ticker_market_idx').on(table.ticker, table.market)]
);

export default security;
