import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

// Same rules as the Fitness page's `logWeightSchema`, minus the form coercion: the API takes JSON.
export const apiCreateWeighInSchema = z.object({
	date: apiDate,
	time: z
		.string()
		.regex(/^\d{2}:\d{2}$/, 'Invalid time format (use HH:MM)')
		.nullable()
		.optional(),
	weightLbs: z.number().positive('Weight must be positive')
});

export const apiWeighInListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		limit: apiListLimit
	})
);

export type ApiCreateWeighInInput = z.infer<typeof apiCreateWeighInSchema>;
