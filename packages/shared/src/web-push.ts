import { and, eq } from 'drizzle-orm';
import type { ColumnBaseConfig, ColumnDataType } from 'drizzle-orm';
import type { BaseSQLiteDatabase, SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { sendNotification, WebPushError } from 'web-push';

export interface NewPushSubscription {
	userId: string;
	endpoint: string;
	p256dh: string;
	auth: string;
	userAgent: string | null;
}

export interface StoredPushSubscription extends NewPushSubscription {
	createdAt: Date;
}

export interface PushSubscriptionStore {
	listByUser(userId: string): Promise<StoredPushSubscription[]>;
	/** Replaces a row with the same endpoint: the device moves to the new user. */
	upsert(subscription: NewPushSubscription): Promise<void>;
	/** With `userId`, only when it belongs to that user. */
	deleteByEndpoint(endpoint: string, userId?: string): Promise<void>;
}

export type PushSubscriptionTable = SQLiteTable & {
	userId: Column<string, true>;
	endpoint: Column<string, true>;
	p256dh: Column<string, true>;
	auth: Column<string, true>;
	userAgent: Column<string, false>;
	createdAt: Column<Date, true>;
};

type Column<TData, TNotNull extends boolean> = SQLiteColumn<
	ColumnBaseConfig<ColumnDataType, string> & { data: TData; notNull: TNotNull }
>;

// oxlint-disable-next-line typescript/no-explicit-any -- each app's schema type differs
type SyncSqliteDb = BaseSQLiteDatabase<'sync', unknown, any>;

/** Takes `getDb` so it can be bound at module scope; the connection opens on first use. */
export function createDrizzlePushSubscriptionStore(
	getDb: () => SyncSqliteDb,
	table: PushSubscriptionTable
): PushSubscriptionStore {
	return {
		async listByUser(userId) {
			return getDb()
				.select({
					userId: table.userId,
					endpoint: table.endpoint,
					p256dh: table.p256dh,
					auth: table.auth,
					userAgent: table.userAgent,
					createdAt: table.createdAt
				})
				.from(table)
				.where(eq(table.userId, userId))
				.all();
		},

		async upsert({ userId, endpoint, p256dh, auth, userAgent }) {
			// The endpoint is the device: re-subscribing replaces its row rather than adding a second
			// one.
			const createdAt = new Date();
			getDb()
				.insert(table)
				.values({ userId, endpoint, p256dh, auth, userAgent, createdAt })
				.onConflictDoUpdate({
					target: table.endpoint,
					set: { userId, p256dh, auth, userAgent, createdAt }
				})
				.run();
		},

		async deleteByEndpoint(endpoint, userId) {
			getDb()
				.delete(table)
				.where(
					userId === undefined
						? eq(table.endpoint, endpoint)
						: and(eq(table.endpoint, endpoint), eq(table.userId, userId))
				)
				.run();
		}
	};
}

export type PushUrgency = 'very-low' | 'low' | 'normal' | 'high';

export interface PushTransportOptions {
	vapid: VapidDetails;
	urgency?: PushUrgency;
	ttl: number;
}

/** Throws only when no answer came back (network error, timeout). */
export interface PushTransport {
	send(
		subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
		payload: string,
		options: PushTransportOptions
	): Promise<{ statusCode: number }>;
}

export interface VapidDetails {
	publicKey: string;
	privateKey: string;
	subject: string;
}

export interface PushNotification {
	title: string;
	body: string;
	url: string;
	/** Notifications with the same tag replace each other on the device. */
	tag?: string;
	urgency?: PushUrgency;
}

export interface PushSendResult {
	delivered: number;
	removed: number;
	failed: number;
}

export interface PushSenderLogger {
	info(message: string, meta?: Record<string, unknown>): void;
	warn(message: string, meta?: Record<string, unknown>): void;
	error(message: string, error?: unknown, meta?: Record<string, unknown>): void;
}

export interface PushSenderDeps {
	/** `null` (or blank keys) turns the sender into a logged no-op. */
	vapid: VapidDetails | null;
	store: PushSubscriptionStore;
	transport: PushTransport;
	logger: PushSenderLogger;
}

/**
 * Push services reject records over 4096 bytes; encryption adds 103. The rest is headroom for the
 * JSON.
 */
const MAX_PAYLOAD_BYTES = 3800;

export const TRUNCATION_SUFFIX = '…open the app for more';

const encoder = new TextEncoder();

function byteLength(text: string): number {
	return encoder.encode(text).length;
}

function buildPayload({ title, body, url, tag }: PushNotification): string {
	const serialize = (text: string) => JSON.stringify({ title, body: text, url, tag });
	const full = serialize(body);
	if (byteLength(full) <= MAX_PAYLOAD_BYTES) return full;

	// Code points, so a cut never splits a surrogate pair.
	const chars = Array.from(body);
	let low = 0;
	let high = chars.length;
	while (low < high) {
		const mid = Math.ceil((low + high) / 2);
		const candidate = serialize(chars.slice(0, mid).join('').trimEnd() + TRUNCATION_SUFFIX);
		if (byteLength(candidate) <= MAX_PAYLOAD_BYTES) low = mid;
		else high = mid - 1;
	}
	return serialize(chars.slice(0, low).join('').trimEnd() + TRUNCATION_SUFFIX);
}

/** Four weeks, so a phone that is off for a while still gets it. */
const DEFAULT_TTL_SECONDS = 2_419_200;

export function isPushConfigured(vapid: VapidDetails | null): vapid is VapidDetails {
	return Boolean(vapid?.publicKey && vapid.privateKey && vapid.subject);
}

/** Never throws for a delivery failure. Without VAPID keys nothing is sent. */
export function createPushSender({ vapid, store, transport, logger }: PushSenderDeps) {
	return {
		async sendToUser(userId: string, notification: PushNotification): Promise<PushSendResult> {
			const result: PushSendResult = { delivered: 0, removed: 0, failed: 0 };
			if (!isPushConfigured(vapid)) {
				logger.info('Push notifications disabled (VAPID keys unset); skipping', {
					title: notification.title
				});
				return result;
			}

			let subscriptions: StoredPushSubscription[];
			try {
				subscriptions = await store.listByUser(userId);
			} catch (error) {
				logger.error('Failed to load push subscriptions', error, { userId });
				return result;
			}
			const payload = buildPayload(notification);

			await Promise.all(
				subscriptions.map(async (subscription) => {
					const target = {
						endpoint: subscription.endpoint,
						keys: { p256dh: subscription.p256dh, auth: subscription.auth }
					};
					let statusCode: number;
					try {
						({ statusCode } = await transport.send(target, payload, {
							vapid,
							urgency: notification.urgency,
							ttl: DEFAULT_TTL_SECONDS
						}));
					} catch (error) {
						result.failed += 1;
						logger.error('Push notification failed', error, { userId });
						return;
					}

					if (statusCode >= 200 && statusCode < 300) {
						result.delivered += 1;
					} else if (statusCode === 404 || statusCode === 410) {
						// The device unsubscribed, uninstalled the app or revoked permission.
						try {
							await store.deleteByEndpoint(subscription.endpoint);
							result.removed += 1;
							logger.info('Push subscription expired; removed', { userId, statusCode });
						} catch (error) {
							result.failed += 1;
							logger.error('Failed to remove expired push subscription', error, { userId });
						}
					} else {
						result.failed += 1;
						logger.error(
							'Push notification failed',
							new Error(`Push service answered ${statusCode}`),
							{ userId, statusCode }
						);
					}
				})
			);

			return result;
		}
	};
}

export type PushSender = ReturnType<typeof createPushSender>;

export interface PushSetupOptions {
	publicKey: string | undefined;
	privateKey: string | undefined;
	contactEmail: string | undefined;
	store: PushSubscriptionStore;
	logger: PushSenderLogger;
	transport?: PushTransport;
}

export function createPushSetup({
	publicKey,
	privateKey,
	contactEmail,
	store,
	logger,
	transport = createWebPushTransport()
}: PushSetupOptions) {
	const vapid: VapidDetails = {
		publicKey: publicKey ?? '',
		privateKey: privateKey ?? '',
		subject: contactEmail ? `mailto:${contactEmail}` : ''
	};
	return {
		vapidPublicKey: isPushConfigured(vapid) ? vapid.publicKey : null,
		pushSubscriptions: store,
		pushSender: createPushSender({ vapid, store, transport, logger })
	};
}

const SEND_TIMEOUT_MS = 10_000;

export function createWebPushTransport(): PushTransport {
	return {
		async send(subscription, payload, { vapid, urgency, ttl }) {
			try {
				const response = await sendNotification(subscription, payload, {
					vapidDetails: vapid,
					TTL: ttl,
					timeout: SEND_TIMEOUT_MS,
					...(urgency ? { urgency } : {})
				});
				return { statusCode: response.statusCode };
			} catch (error) {
				// `web-push` rejects on any non-2xx answer; hand the status back to the sender.
				if (error instanceof WebPushError) return { statusCode: error.statusCode };
				throw error;
			}
		}
	};
}
