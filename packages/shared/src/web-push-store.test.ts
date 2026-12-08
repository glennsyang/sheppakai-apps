// Runs the shared push subscription store against a real (in-memory) SQLite table. Each app
// keeps a thin test against its own schema and migrations.
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { beforeEach, describe, expect, it } from 'vitest';

import { createDrizzlePushSubscriptionStore, type PushSubscriptionStore } from './web-push';

const pushSubscription = sqliteTable('push_subscription', {
	id: text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	userId: text('user_id').notNull(),
	endpoint: text('endpoint').notNull().unique(),
	p256dh: text('p256dh').notNull(),
	auth: text('auth').notNull(),
	userAgent: text('user_agent'),
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull()
});

function buildDb() {
	const connection = new Database(':memory:');
	connection.exec(`CREATE TABLE push_subscription (
		id text PRIMARY KEY NOT NULL,
		user_id text NOT NULL,
		endpoint text NOT NULL UNIQUE,
		p256dh text NOT NULL,
		auth text NOT NULL,
		user_agent text,
		created_at integer NOT NULL
	)`);
	return drizzle(connection);
}

let db: ReturnType<typeof buildDb>;
let store: PushSubscriptionStore;

beforeEach(() => {
	db = buildDb();
	store = createDrizzlePushSubscriptionStore(() => db, pushSubscription);
});

function device(userId: string, name: string, keys = name) {
	return {
		userId,
		endpoint: `https://push.example.com/${name}`,
		p256dh: `${keys}-p256dh`,
		auth: `${keys}-auth`,
		userAgent: `${name} browser`
	};
}

const endpoints = (rows: { endpoint: string }[]) => rows.map((row) => row.endpoint).sort();

describe('createDrizzlePushSubscriptionStore', () => {
	it("lists only the user's own devices", async () => {
		await store.upsert(device('ana', 'phone'));
		await store.upsert(device('ana', 'laptop'));
		await store.upsert(device('bo', 'tablet'));

		const rows = await store.listByUser('ana');

		expect(endpoints(rows)).toEqual([
			'https://push.example.com/laptop',
			'https://push.example.com/phone'
		]);
		expect(rows.find((row) => row.endpoint.endsWith('phone'))).toEqual({
			userId: 'ana',
			endpoint: 'https://push.example.com/phone',
			p256dh: 'phone-p256dh',
			auth: 'phone-auth',
			userAgent: 'phone browser',
			createdAt: expect.any(Date)
		});
	});

	it('upserts by endpoint: new keys replace old ones, and the device can change user', async () => {
		await store.upsert(device('ana', 'phone'));
		await store.upsert(device('bo', 'phone', 'rotated'));

		expect(await store.listByUser('ana')).toEqual([]);
		const [row] = await store.listByUser('bo');
		expect(row).toMatchObject({ p256dh: 'rotated-p256dh', auth: 'rotated-auth' });
		expect(db.select().from(pushSubscription).all()).toHaveLength(1);
	});

	it('deletes by endpoint', async () => {
		await store.upsert(device('ana', 'phone'));
		await store.upsert(device('ana', 'laptop'));

		await store.deleteByEndpoint('https://push.example.com/phone');

		expect(endpoints(await store.listByUser('ana'))).toEqual(['https://push.example.com/laptop']);
	});

	it("leaves another user's device alone when the delete is scoped to a user", async () => {
		await store.upsert(device('bo', 'tablet'));

		await store.deleteByEndpoint('https://push.example.com/tablet', 'ana');

		expect(await store.listByUser('bo')).toHaveLength(1);
	});

	it('deletes a device scoped to its own user', async () => {
		await store.upsert(device('ana', 'phone'));

		await store.deleteByEndpoint('https://push.example.com/phone', 'ana');

		expect(await store.listByUser('ana')).toEqual([]);
	});
});
