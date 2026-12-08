// The Push Sender (ADR 0001): sends a Push Notification to every device where a user turned
// notifications on. Each app implements the subscription store over its own table and binds
// one sender with its VAPID keys; production uses `createWebPushTransport()`.

import { sendNotification, WebPushError } from 'web-push';

/** A device's push subscription, as the browser's `PushSubscription.toJSON()` gives it. */
export interface NewPushSubscription {
	userId: string;
	endpoint: string;
	p256dh: string;
	auth: string;
	/** A short label for the device (from the User-Agent), or `null`. */
	userAgent: string | null;
}

export interface StoredPushSubscription extends NewPushSubscription {
	createdAt: Date;
}

/** Each app implements this over its own push subscription table. */
export interface PushSubscriptionStore {
	listByUser(userId: string): Promise<StoredPushSubscription[]>;
	/** Insert, or replace the row with the same endpoint (a device moves to the new user). */
	upsert(subscription: NewPushSubscription): Promise<void>;
	/** Delete the row with this endpoint; with `userId`, only when it belongs to that user. */
	deleteByEndpoint(endpoint: string, userId?: string): Promise<void>;
}

export type PushUrgency = 'very-low' | 'low' | 'normal' | 'high';

export interface PushTransportOptions {
	vapid: VapidDetails;
	urgency?: PushUrgency;
	/** Seconds the push service keeps an undelivered message. */
	ttl: number;
}

/**
 * Sends one encrypted payload to one subscription and returns the push service's HTTP status
 * (2xx or not). Throws only when no answer came back (network error, timeout).
 */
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
	/** `mailto:` contact the push services can reach the operator at. */
	subject: string;
}

export interface PushNotification {
	title: string;
	body: string;
	/** Path (or same-origin URL) the notification opens when tapped. */
	url: string;
	/** Notifications with the same tag replace each other on the device. */
	tag?: string;
	urgency?: PushUrgency;
}

export interface PushSendResult {
	delivered: number;
	/** Subscriptions deleted because the push service said they are gone (404/410). */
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
 * Push services reject records over 4096 bytes; aes128gcm encryption adds 103. This leaves
 * headroom for the JSON wrapping.
 */
const MAX_PAYLOAD_BYTES = 3800;

export const TRUNCATION_SUFFIX = '…open the app for more';

const encoder = new TextEncoder();

function byteLength(text: string): number {
	return encoder.encode(text).length;
}

/**
 * The JSON the service worker reads (see ./push-service-worker). A body too long for one push
 * is cut at a character boundary and ends with TRUNCATION_SUFFIX.
 */
function buildPayload({ title, body, url, tag }: PushNotification): string {
	const serialize = (text: string) => JSON.stringify({ title, body: text, url, tag });
	const full = serialize(body);
	if (byteLength(full) <= MAX_PAYLOAD_BYTES) return full;

	// Code points, so a cut never splits a surrogate pair. Binary search for the longest
	// prefix that still fits with the suffix.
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

/** Four weeks, the `web-push` default: a phone that is off for a while still gets it. */
const DEFAULT_TTL_SECONDS = 2_419_200;

/** Whether VAPID keys are configured, i.e. whether push is on for this app. */
export function isPushConfigured(vapid: VapidDetails | null): vapid is VapidDetails {
	return Boolean(vapid?.publicKey && vapid.privateKey && vapid.subject);
}

/**
 * Never throws for a delivery failure: callers (reminder jobs, threshold alerts, the Profile
 * test button) carry on whatever happened. Fails closed like `sendNtfy`: without VAPID keys
 * nothing is sent.
 */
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

/** A push service that has not answered in this long is treated as a failed send. */
const SEND_TIMEOUT_MS = 10_000;

/** The production transport: encrypts and signs with the `web-push` library. */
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
