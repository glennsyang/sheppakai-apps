import type { SubmitFunction } from '$app/forms';
import { getPushSubscription } from '@sheppakai/shared/push-client';

/**
 * `use:enhance` callback for the sign-out forms: signing out stops Push Notifications on this
 * device. It posts the device's endpoint so the server deletes it, and the browser drops its
 * subscription. Push cleanup never blocks signing out.
 */
export const signOutWithPush: SubmitFunction = async ({ formData }) => {
	try {
		const subscription = 'serviceWorker' in navigator ? await getPushSubscription() : null;
		if (subscription) {
			formData.set('endpoint', subscription.endpoint);
			await subscription.unsubscribe();
		}
	} catch {
		// Never let push cleanup block signing out.
	}
};
