import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Must match better-auth's rateLimit model exactly: it fills only these fields, so add no NOT NULL
// columns.
const rateLimit = sqliteTable('rate_limit', {
	id: text('id').primaryKey(),
	key: text('key').notNull().unique(),
	count: integer('count').notNull(),
	lastRequest: integer('last_request').notNull() // ms epoch; better-auth treats it as a plain number
});

export default rateLimit;
