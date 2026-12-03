import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// The local call budget: Market data provider calls made on each UTC day (`YYYY-MM-DD`).
const providerCallCount = sqliteTable('provider_call_count', {
	day: text('day').primaryKey(),
	calls: integer('calls').notNull().default(0)
});

export default providerCallCount;
