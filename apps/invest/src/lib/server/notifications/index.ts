import { AUTH_ALERTS_URL } from '$app/env/private';
import { sendNtfy } from '@sheppakai/shared/ntfy';

import type { AlertNotifier } from '../alerts';
import { sendAlertEmail } from '../email/index';
import { logger } from '../logger';
import { pushSender, vapidPublicKey } from '../push/index';

export async function sendAuthAlerts(message: string, title = 'App Alert', priority = 3) {
	return sendNtfy(AUTH_ALERTS_URL, message, { title, priority, logger });
}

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
