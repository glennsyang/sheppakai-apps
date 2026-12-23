import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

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
