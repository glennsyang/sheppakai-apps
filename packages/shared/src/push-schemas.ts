import { z } from 'zod';

const endpoint = z.url({ protocol: /^https$/ }).max(2048);

export const pushEndpointSchema = z.object({ endpoint });

export const pushSubscriptionSchema = z.object({
	endpoint,
	// Bounded, not exact.
	p256dh: z.string().min(1).max(256),
	auth: z.string().min(1).max(256)
});

/** superforms still wants a schema for a form with no fields. */
export const emptyPushFormSchema = z.object({});
