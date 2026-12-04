import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { CURRENCIES } from '../../../securities';

// A stored glossary **FX rate**: CAD for one unit of `currency` on `date`, as a decimal string.
// Every row the provider reports is kept, weekends included; for a date with no row, the latest
// rate before it applies. Only USD in v1.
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
