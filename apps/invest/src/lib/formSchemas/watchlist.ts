import { z } from 'zod';

import { PRICE_DP } from '../decimal';
import { decimalField } from './transactions';

/** The longest watchlist note. */
export const WATCH_NOTE_MAX = 500;

const targetPrice = decimalField('target price', PRICE_DP, { optional: true });
const note = z
	.string()
	.trim()
	.max(WATCH_NOTE_MAX, `Keep it to ${WATCH_NOTE_MAX} characters or fewer`);

/** A Security added to the Watchlist; "also alert me" needs a target price to alert at. */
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

/** A Watchlist entry's target price and note, edited. */
export const updateWatchSchema = z.object({
	id: z.string().min(1, 'Watchlist entry ID is required'),
	targetPrice,
	note
});

/** Removing a Watchlist entry. */
export const watchIdSchema = z.object({
	id: z.string().min(1, 'Watchlist entry ID is required')
});

/** An AI analysis of a Watchlist entry; `runAgain` makes a new one though today has one. */
export const analyzeSchema = watchIdSchema.extend({ runAgain: z.boolean() });
