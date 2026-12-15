import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// The local call budget: calls made to each Market data provider on each UTC day (`YYYY-MM-DD`).
// Rows from before providers were counted apart belong to `eodhd` (migration 0012).
const providerCallCount = sqliteTable(
	'provider_call_count',
	{
		provider: text('provider').notNull(),
		day: text('day').notNull(),
		calls: integer('calls').notNull().default(0)
	},
	(table) => [primaryKey({ columns: [table.provider, table.day] })]
);

export default providerCallCount;
