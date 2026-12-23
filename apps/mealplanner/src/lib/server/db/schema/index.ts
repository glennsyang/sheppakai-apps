import { relations } from 'drizzle-orm';
import { sqliteTable, text, integer, real, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

import { generateId } from '../utils';

export const user = sqliteTable('user', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
	image: text('image'),
	// Names and types must match better-auth's admin plugin schema.
	role: text('role').notNull().default('user'),
	banned: integer('banned', { mode: 'boolean' }).notNull().default(false),
	banReason: text('ban_reason'),
	banExpires: integer('ban_expires', { mode: 'timestamp' }),
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
});

export const session = sqliteTable('session', {
	id: text('id').primaryKey(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	token: text('token').notNull().unique(),
	expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
	ipAddress: text('ip_address'),
	userAgent: text('user_agent'),
	impersonatedBy: text('impersonated_by'),
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
});

export const account = sqliteTable(
	'account',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		accountId: text('account_id').notNull(),
		providerId: text('provider_id').notNull(),
		// Required by better-auth 1.7+; every account here is a credential account.
		issuer: text('issuer').notNull().default('local:credential'),
		accessToken: text('access_token'),
		refreshToken: text('refresh_token'),
		idToken: text('id_token'),
		accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
		refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
		scope: text('scope'),
		password: text('password'),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
	},
	(table) => [uniqueIndex('account_issuer_account_id_idx').on(table.issuer, table.accountId)]
);

export const verification = sqliteTable('verification', {
	id: text('id').primaryKey(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
	createdAt: integer('created_at', { mode: 'timestamp' }),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
});

// Must match better-auth's rateLimit model exactly: it fills only these fields, so add no NOT NULL
// columns.
export const rateLimit = sqliteTable('rate_limit', {
	id: text('id').primaryKey(),
	key: text('key').notNull().unique(),
	count: integer('count').notNull(),
	lastRequest: integer('last_request').notNull() // ms epoch; better-auth treats it as a plain number
});

// Field names must match the `@better-auth/passkey` plugin's `passkey` model exactly.
export const passkey = sqliteTable(
	'passkey',
	{
		id: text('id').primaryKey(),
		name: text('name'),
		publicKey: text('public_key').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		credentialID: text('credential_id').notNull().unique(),
		counter: integer('counter').notNull(),
		deviceType: text('device_type').notNull(),
		backedUp: integer('backed_up', { mode: 'boolean' }).notNull(),
		transports: text('transports'),
		aaguid: text('aaguid'),
		createdAt: integer('created_at', { mode: 'timestamp' })
	},
	(table) => [index('passkey_user_id_idx').on(table.userId)]
);

// Table and field names must match the `@better-auth/api-key` plugin's `apikey` model exactly.
export const apiKey = sqliteTable('apikey', {
	id: text('id').primaryKey().$defaultFn(generateId),
	configId: text('config_id').notNull().default('default'),
	name: text('name'),
	start: text('start'),
	prefix: text('prefix'),
	key: text('key').notNull().unique(),
	referenceId: text('reference_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	refillInterval: integer('refill_interval'),
	refillAmount: integer('refill_amount'),
	lastRefillAt: integer('last_refill_at', { mode: 'timestamp' }),
	enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
	rateLimitEnabled: integer('rate_limit_enabled', { mode: 'boolean' }).notNull().default(true),
	rateLimitTimeWindow: integer('rate_limit_time_window'),
	rateLimitMax: integer('rate_limit_max'),
	requestCount: integer('request_count').notNull().default(0),
	remaining: integer('remaining'),
	lastRequest: integer('last_request', { mode: 'timestamp' }),
	expiresAt: integer('expires_at', { mode: 'timestamp' }),
	permissions: text('permissions'),
	metadata: text('metadata'),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
});

export const apiAuditLog = sqliteTable(
	'api_audit_log',
	{
		id: text('id').primaryKey().$defaultFn(generateId),
		// No FK to apiKey.id: the audit trail must survive a key being revoked.
		apiKeyId: text('api_key_id').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		method: text('method').notNull(),
		path: text('path').notNull(),
		action: text('action').notNull(),
		statusCode: integer('status_code').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [index('api_audit_log_user_created_idx').on(table.userId, table.createdAt)]
);

export const apiAuditLogRelations = relations(apiAuditLog, ({ one }) => ({
	user: one(user, { fields: [apiAuditLog.userId], references: [user.id] })
}));

// Household data: `user_id` only records the creator. ON DELETE SET NULL, never cascade, or
// removing a member would delete rows the other still relies on.

export const pantryItems = sqliteTable('pantry_items', {
	id: text('id').primaryKey(),
	userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
	name: text('name').notNull(),
	quantity: real('quantity'),
	unit: text('unit'),
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
});

export const recipes = sqliteTable('recipes', {
	id: text('id').primaryKey(),
	userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
	name: text('name').notNull(),
	description: text('description').notNull(),
	ingredientsJson: text('ingredients_json').notNull(),
	instructionsJson: text('instructions_json').notNull(),
	prepTimeMinutes: integer('prep_time_minutes').notNull(),
	servings: integer('servings').notNull(),
	source: text('source', { enum: ['suggested', 'custom', 'imported'] })
		.notNull()
		.default('suggested'),
	rating: integer('rating'),
	sourceUrl: text('source_url'),
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
});

export const recipeCooks = sqliteTable(
	'recipe_cooks',
	{
		id: text('id').primaryKey(),
		recipeId: text('recipe_id')
			.notNull()
			.references(() => recipes.id, { onDelete: 'cascade' }),
		userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
		cookedOn: text('cooked_on').notNull(),
		notes: text('notes').notNull().default(''),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
	},
	(table) => [index('recipe_cooks_recipe_id_idx').on(table.recipeId)]
);

// The unique indexes stop concurrent writes creating duplicates.
export const mealPlans = sqliteTable(
	'meal_plans',
	{
		id: text('id').primaryKey(),
		userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
		weekStartDate: text('week_start_date').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
	},
	(table) => [uniqueIndex('meal_plans_week_start_date_idx').on(table.weekStartDate)]
);

export const mealPlanEntries = sqliteTable(
	'meal_plan_entries',
	{
		id: text('id').primaryKey(),
		mealPlanId: text('meal_plan_id')
			.notNull()
			.references(() => mealPlans.id, { onDelete: 'cascade' }),
		dayOfWeek: integer('day_of_week').notNull(),
		recipeId: text('recipe_id')
			.notNull()
			.references(() => recipes.id, { onDelete: 'cascade' }),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
	},
	(table) => [uniqueIndex('meal_plan_entries_plan_day_idx').on(table.mealPlanId, table.dayOfWeek)]
);

// `item_key` is normalized name + unit group, or `manual:<id>` for rows regeneration never touches.
// The `pantry_*` columns let un-ticking undo exactly what ticking did.
export const shoppingListItems = sqliteTable(
	'shopping_list_items',
	{
		id: text('id').primaryKey(),
		userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
		weekStartDate: text('week_start_date').notNull(),
		itemKey: text('item_key').notNull(),
		name: text('name').notNull(),
		quantity: real('quantity'),
		unit: text('unit'),
		aisle: text('aisle').notNull(),
		checked: integer('checked', { mode: 'boolean' }).notNull().default(false),
		manual: integer('manual', { mode: 'boolean' }).notNull().default(false),
		pantryItemId: text('pantry_item_id').references(() => pantryItems.id, {
			onDelete: 'set null'
		}),
		pantryAddedQuantity: real('pantry_added_quantity'),
		pantryCreated: integer('pantry_created', { mode: 'boolean' }).notNull().default(false),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
	},
	(table) => [
		uniqueIndex('shopping_list_items_week_key_idx').on(table.weekStartDate, table.itemKey)
	]
);
