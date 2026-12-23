import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import security from './security';

// Raw as-traded close in the native currency, as a decimal string.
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
