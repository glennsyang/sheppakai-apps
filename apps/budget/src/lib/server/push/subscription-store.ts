import type { PushSubscriptionStore } from '@sheppakai/shared/web-push';
import { and, eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';

import type * as schema from '../db/schema';
import { pushSubscription } from '../db/schema';

type Db = BetterSQLite3Database<typeof schema>;

/**
 * Budget's Push Subscriptions, for the shared Push Sender and Profile actions. Takes `getDb`
 * so it can be bound once at module scope; the connection opens on first use.
 */
export function createPushSubscriptionStore(getDb: () => Db): PushSubscriptionStore {
	return {
		async listByUser(userId) {
			return getDb()
				.select({
					userId: pushSubscription.userId,
					endpoint: pushSubscription.endpoint,
					p256dh: pushSubscription.p256dh,
					auth: pushSubscription.auth,
					userAgent: pushSubscription.userAgent,
					createdAt: pushSubscription.createdAt
				})
				.from(pushSubscription)
				.where(eq(pushSubscription.userId, userId))
				.all();
		},

		async upsert({ userId, endpoint, p256dh, auth, userAgent }) {
			// The endpoint is the device: re-subscribing (rotated keys, or another member signed in
			// on it) replaces the row rather than adding a second one.
			getDb()
				.insert(pushSubscription)
				.values({ userId, endpoint, p256dh, auth, userAgent, createdAt: new Date() })
				.onConflictDoUpdate({
					target: pushSubscription.endpoint,
					set: { userId, p256dh, auth, userAgent, createdAt: new Date() }
				})
				.run();
		},

		async deleteByEndpoint(endpoint, userId) {
			getDb()
				.delete(pushSubscription)
				.where(
					userId === undefined
						? eq(pushSubscription.endpoint, endpoint)
						: and(eq(pushSubscription.endpoint, endpoint), eq(pushSubscription.userId, userId))
				)
				.run();
		}
	};
}
