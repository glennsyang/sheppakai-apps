// Profile page actions for Push Notifications (ADR 0001): turn notifications on or off on
// this device and send a test. Each app binds its subscription store and Push Sender once in
// its profile `+page.server.ts` and spreads the result into `actions`. The page's
// `PushDevice` (./push-device.svelte) posts the browser's subscription through a hidden superForm.

import { isRedirect } from '@sveltejs/kit';
import { zod4 } from 'sveltekit-superforms/adapters';
import { message, superValidate } from 'sveltekit-superforms/server';

import { invalidAuthForm as invalidForm } from './auth-form-handler';
import { requireAuth } from './auth-guard';
import { emptyPushFormSchema, pushEndpointSchema, pushSubscriptionSchema } from './push-schemas';
import { createUserRateLimiter, rateLimitedMessage } from './rate-limiter';
import type { PushSender, PushSubscriptionStore } from './web-push';

export interface PushActionsDeps {
	/** Shown as the test notification's title. */
	appName: string;
	store: PushSubscriptionStore;
	sender: Pick<PushSender, 'sendToUser'>;
	logger: {
		info(message: string, meta?: Record<string, unknown>): void;
		error(message: string, error?: unknown, meta?: Record<string, unknown>): void;
	};
}

/** Long enough to tell devices apart, short enough not to bloat the row. */
const USER_AGENT_MAX = 255;

export function createPushActions({ appName, store, sender, logger }: PushActionsDeps) {
	// Each test is a real push to every device of the user; stop a held-down button spamming them.
	const testLimiter = createUserRateLimiter([5, 'm']);

	return {
		subscribePush: requireAuth(async ({ request }, user) => {
			const form = await superValidate(request, zod4(pushSubscriptionSchema));
			if (!form.valid) return invalidForm(form);

			try {
				await store.upsert({
					userId: user.id,
					endpoint: form.data.endpoint,
					p256dh: form.data.p256dh,
					auth: form.data.auth,
					userAgent: request.headers.get('user-agent')?.slice(0, USER_AGENT_MAX) || null
				});
			} catch (error) {
				if (isRedirect(error)) throw error;
				logger.error('Failed to save push subscription', error, { userId: user.id });
				return message(
					form,
					{ type: 'error', text: 'Could not turn on notifications. Please try again.' },
					{ status: 500 }
				);
			}

			logger.info('Push subscription saved', { userId: user.id });
			return message(form, { type: 'success', text: 'Notifications are on for this device.' });
		}),

		unsubscribePush: requireAuth(async ({ request }, user) => {
			const form = await superValidate(request, zod4(pushEndpointSchema));
			if (!form.valid) return invalidForm(form);

			try {
				// Scoped to the user: a posted endpoint can't remove someone else's device.
				await store.deleteByEndpoint(form.data.endpoint, user.id);
			} catch (error) {
				if (isRedirect(error)) throw error;
				logger.error('Failed to delete push subscription', error, { userId: user.id });
				return message(
					form,
					{ type: 'error', text: 'Could not turn off notifications. Please try again.' },
					{ status: 500 }
				);
			}

			logger.info('Push subscription deleted', { userId: user.id });
			return message(form, { type: 'success', text: 'Notifications are off for this device.' });
		}),

		sendTestPush: requireAuth(async (event, user) => {
			const form = await superValidate(event.request, zod4(emptyPushFormSchema));

			const rateLimitStatus = await testLimiter.check(event, { userId: user.id });
			if (rateLimitStatus.limited) {
				return rateLimitedMessage(form, rateLimitStatus.retryAfter);
			}

			// The sender never throws for delivery failures; it reports them in the result.
			const result = await sender.sendToUser(user.id, {
				title: appName,
				body: 'Notifications are working.',
				url: '/profile',
				tag: 'push-test'
			});

			if (result.delivered === 0) {
				return message(
					form,
					{
						type: 'error',
						text: 'The test notification did not reach any device. Turn notifications off and on again, then retry.'
					},
					{ status: 502 }
				);
			}

			return message(form, { type: 'success', text: 'Test notification sent.' });
		})
	};
}
