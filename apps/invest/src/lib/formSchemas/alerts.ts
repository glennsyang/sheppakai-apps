import { z } from 'zod';

import { ALERT_DIRECTIONS } from '../alerts';
import { PRICE_DP } from '../decimal';
import { decimalField } from './transactions';

export const createAlertSchema = z.object({
	securityId: z.string().min(1, 'Pick a security'),
	direction: z.enum(ALERT_DIRECTIONS),
	price: decimalField('alert price', PRICE_DP)
});

export const alertIdSchema = z.object({ id: z.string().min(1, 'Alert ID is required') });
