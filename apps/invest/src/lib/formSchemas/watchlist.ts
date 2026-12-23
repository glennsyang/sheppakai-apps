import { z } from 'zod';

import { PRICE_DP } from '../decimal';
import { decimalField } from './transactions';

export const WATCH_NOTE_MAX = 500;

const targetPrice = decimalField('target price', PRICE_DP, { optional: true });
const note = z
	.string()
	.trim()
	.max(WATCH_NOTE_MAX, `Keep it to ${WATCH_NOTE_MAX} characters or fewer`);

export const createWatchSchema = z
	.object({
		securityId: z.string().min(1, 'Pick a security'),
		targetPrice,
		note,
		alsoAlert: z.boolean()
	})
	.refine((value) => !value.alsoAlert || value.targetPrice !== '', {
		message: 'Enter a target price to be alerted at',
		path: ['targetPrice']
	});

export const updateWatchSchema = z.object({
	id: z.string().min(1, 'Watchlist entry ID is required'),
	targetPrice,
	note
});

export const watchIdSchema = z.object({
	id: z.string().min(1, 'Watchlist entry ID is required')
});

export const analyzeSchema = watchIdSchema.extend({ runAgain: z.boolean() });
