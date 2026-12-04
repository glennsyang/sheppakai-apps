import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import security from './security';

// A Security's raw as-traded close in its native currency on one date, as a decimal string. Filled
// by the Daily update and the Backfill on pick; one row per trading day the provider reports.
const securityClose = sqliteTable(
	'security_close',
	{
		securityId: text('security_id')
			.notNull()
			.references(() => security.id, { onDelete: 'cascade' }),
		date: text('date').notNull(),
		close: text('close').notNull()
	},
	(table) => [primaryKey({ columns: [table.securityId, table.date] })]
);

export default securityClose;
