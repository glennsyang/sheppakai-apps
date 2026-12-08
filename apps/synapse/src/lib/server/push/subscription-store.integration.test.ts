// Runs the push subscription store against the app's real schema and migrations.
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import type { Db } from '../notification-jobs/run-job';
import { buildTestDb, TEST_USER } from '../notification-jobs/test-harness';
import { createPushSubscriptionStore } from './subscription-store';

const OTHER_USER = { id: 'user-2', name: 'Other', email: 'other@example.com' };

let db: Db;
let store: ReturnType<typeof createPushSubscriptionStore>;

beforeEach(() => {
	db = buildTestDb();
	const now = new Date('2026-01-01T00:00:00Z');
	db.insert(schema.user)
		.values({ ...OTHER_USER, createdAt: now, updatedAt: now })
		.run();
	store = createPushSubscriptionStore(() => db);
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

describe('push subscription store', () => {
	it("lists only the user's own devices", async () => {
		await store.upsert(device(TEST_USER.id, 'phone'));
		await store.upsert(device(TEST_USER.id, 'laptop'));
		await store.upsert(device(OTHER_USER.id, 'tablet'));

		const rows = await store.listByUser(TEST_USER.id);

		expect(endpoints(rows)).toEqual([
			'https://push.example.com/laptop',
			'https://push.example.com/phone'
		]);
		expect(rows.find((row) => row.endpoint.endsWith('phone'))).toMatchObject({
			userId: TEST_USER.id,
			p256dh: 'phone-p256dh',
			auth: 'phone-auth',
			userAgent: 'phone browser',
			createdAt: expect.any(Date)
		});
	});

	it('upserts by endpoint: new keys replace old ones, and the device can change user', async () => {
		await store.upsert(device(TEST_USER.id, 'phone'));
		await store.upsert(device(OTHER_USER.id, 'phone', 'rotated'));

		expect(await store.listByUser(TEST_USER.id)).toEqual([]);
		const [row] = await store.listByUser(OTHER_USER.id);
		expect(row).toMatchObject({ p256dh: 'rotated-p256dh', auth: 'rotated-auth' });
		expect(db.select().from(schema.pushSubscription).all()).toHaveLength(1);
	});

	it('deletes by endpoint', async () => {
		await store.upsert(device(TEST_USER.id, 'phone'));
		await store.upsert(device(TEST_USER.id, 'laptop'));

		await store.deleteByEndpoint('https://push.example.com/phone');

		expect(endpoints(await store.listByUser(TEST_USER.id))).toEqual([
			'https://push.example.com/laptop'
		]);
	});

	it("leaves another user's device alone when the delete is scoped to a user", async () => {
		await store.upsert(device(OTHER_USER.id, 'tablet'));

		await store.deleteByEndpoint('https://push.example.com/tablet', TEST_USER.id);

		expect(await store.listByUser(OTHER_USER.id)).toHaveLength(1);
	});

	it("removes a user's devices when the user is deleted", async () => {
		await store.upsert(device(TEST_USER.id, 'phone'));
		await store.upsert(device(OTHER_USER.id, 'tablet'));

		db.delete(schema.user).where(eq(schema.user.id, TEST_USER.id)).run();

		const rows = db.select().from(schema.pushSubscription).all();
		expect(endpoints(rows)).toEqual(['https://push.example.com/tablet']);
	});
});
