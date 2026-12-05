import { z } from 'zod';

import { ALERT_DIRECTIONS } from '../alerts';
import { PRICE_DP } from '../decimal';
import { decimalField } from './transactions';

/** A new price Alert on a Security (glossary **Alert**). */
export const createAlertSchema = z.object({
	securityId: z.string().min(1, 'Pick a security'),
	direction: z.enum(ALERT_DIRECTIONS),
	price: decimalField('alert price', PRICE_DP)
});

/** Re-arming or deleting an Alert. */
export const alertIdSchema = z.object({ id: z.string().min(1, 'Alert ID is required') });
