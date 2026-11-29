import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

const MealTypeEnum = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);

export const apiCreateMealSchema = z.object({
	date: apiDate,
	timeOfDay: MealTypeEnum,
	description: z.string().min(1, 'Description is required'),
	caloriesEstimate: z.number().int().positive().optional()
});

export const apiUpdateMealSchema = z.object({
	date: apiDate.optional(),
	timeOfDay: MealTypeEnum.optional(),
	description: z.string().min(1, 'Description is required').optional(),
	caloriesEstimate: z.number().int().positive().nullable().optional()
});

export const apiMealListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		timeOfDay: MealTypeEnum.optional(),
		limit: apiListLimit
	})
);

export type ApiCreateMealInput = z.infer<typeof apiCreateMealSchema>;
export type ApiUpdateMealInput = z.infer<typeof apiUpdateMealSchema>;
