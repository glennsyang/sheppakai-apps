import { AUTH_ALERTS_URL, INVEST_ALERTS_URL } from '$app/env/private';
import { sendNtfy } from '@sheppakai/shared/ntfy';

import type { AlertNotifier } from '../alerts';
import { sendAlertEmail } from '../email/index';
import { logger } from '../logger';

/**
 * Sends a security/auth notification to your phone
 * @param message The main body of the notification
 * @param title Optional title
 * @param priority 1-5 (5 is max/urgent)
 */
export async function sendAuthAlerts(message: string, title = 'App Alert', priority = 3) {
	return sendNtfy(AUTH_ALERTS_URL, message, { title, priority, logger });
}

/** Whether an ntfy URL is the `.invalid` placeholder `INVEST_ALERTS_URL` defaults to (push off). */
const isPlaceholder = (url: string) => {
	const host = URL.parse(url)?.hostname ?? 'invalid';
	return host === 'invalid' || host.endsWith('.invalid');
};

/**
 * The Daily update's channels for fired price Alerts: email through Brevo (its env vars are
 * required, so always on) and an ntfy push on `INVEST_ALERTS_URL`, off while it is unset.
 */
export function alertNotifier(): AlertNotifier {
	return {
		email: sendAlertEmail,
		push: isPlaceholder(INVEST_ALERTS_URL)
			? null
			: async ({ title, message }) => {
					const sent = await sendNtfy(INVEST_ALERTS_URL, message, {
						title,
						tags: 'chart_with_upwards_trend',
						logger
					});
					if (!sent) throw new Error('ntfy did not accept the price alert push');
				}
	};
}
