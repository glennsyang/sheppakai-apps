import { apiDate, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

import { isMoodValue, type MoodValue } from '#lib/utils/mood.js';

export const apiUpsertMoodSchema = z
	.object({
		date: apiDate,
		mood: z.custom<MoodValue>(
			(value) => typeof value === 'string' && isMoodValue(value),
			'Choose a valid mood'
		),
		customMood: z.string().trim().max(40, 'Custom mood must be 40 characters or fewer').optional(),
		notes: z.string().trim().max(280, 'Notes must be 280 characters or fewer').optional()
	})
	.superRefine((data, ctx) => {
		if (data.mood === 'custom' && !data.customMood?.trim()) {
			ctx.addIssue({
				code: 'custom',
				message: 'Add a custom mood label',
				path: ['customMood']
			});
		}
	});

export const apiMoodListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional()
	})
);
