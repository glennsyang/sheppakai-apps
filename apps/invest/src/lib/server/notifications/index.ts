import { AUTH_ALERTS_URL } from '$app/env/private';
import { sendNtfy } from '@sheppakai/shared/ntfy';

import type { AlertNotifier } from '../alerts';
import { sendAlertEmail } from '../email/index';
import { logger } from '../logger';
import { pushSender, vapidPublicKey } from '../push/index';

/** Sends an operator auth alert through ntfy (see `sendNtfy`); `priority` is 1-5 (5 is urgent). */
export async function sendAuthAlerts(message: string, title = 'App Alert', priority = 3) {
	return sendNtfy(AUTH_ALERTS_URL, message, { title, priority, logger });
}

/**
 * The Daily update's channels for Fired Alerts: email through Brevo (its env vars are required,
 * so always on) and a Push Notification to each device of the owner, off while the VAPID keys
 * are unset. The Push Sender logs its own delivery failures and never throws for them.
 */
export function alertNotifier(): AlertNotifier {
	return {
		email: sendAlertEmail,
		push: vapidPublicKey
			? async (userId, notification) => {
					await pushSender.sendToUser(userId, notification);
				}
			: null
	};
}
