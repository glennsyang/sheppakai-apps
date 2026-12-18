import { AUTH_ALERTS_URL } from '$app/env/private';
import { sendNtfy } from '@sheppakai/shared/ntfy';

import { logger } from '#lib/server/logger.js';

/** Sends an operator auth alert through ntfy (see `sendNtfy`); `priority` is 1-5 (5 is urgent). */
export async function sendAuthAlerts(message: string, title = 'App Alert', priority = 3) {
	return sendNtfy(AUTH_ALERTS_URL, message, { title, priority, logger });
}
