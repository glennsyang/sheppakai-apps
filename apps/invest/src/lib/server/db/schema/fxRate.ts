import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { CURRENCIES } from '../../../securities';

// CAD for one unit of `currency`, as a decimal string.
const fxRate = sqliteTable(
	'fx_rate',
	{
		currency: text('currency', { enum: CURRENCIES }).notNull(),
		date: text('date').notNull(),
		rate: text('rate').notNull()
	},
	(table) => [primaryKey({ columns: [table.currency, table.date] })]
);

export default fxRate;
