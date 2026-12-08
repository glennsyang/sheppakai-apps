import { z } from 'zod';

// Push service endpoints are long HTTPS URLs (FCM, Mozilla autopush, Apple web push).
const endpoint = z.url({ protocol: /^https$/ }).max(2048);

/** A device's endpoint, sent by "Turn off notifications on this device" and sign-out. */
export const pushEndpointSchema = z.object({ endpoint });

/** The browser's `PushSubscription.toJSON()`, flattened into form fields. */
export const pushSubscriptionSchema = z.object({
	endpoint,
	// base64url ECDH public key (87 chars) and auth secret (22 chars); bounded, not exact.
	p256dh: z.string().min(1).max(256),
	auth: z.string().min(1).max(256)
});

/** "Send a test notification" posts no fields; superforms still wants a schema for its form. */
export const emptyPushFormSchema = z.object({});
