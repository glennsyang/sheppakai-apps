import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

import { incomeSchema } from '#lib/formSchemas/index.js';

export const apiCreateIncomeSchema = incomeSchema.omit({ id: true });

export const apiIncomeListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		month: z.coerce.number().int().min(1).max(12).optional(),
		year: z.coerce.number().int().min(2000).max(2100).optional(),
		// Bounds a bare GET so it can't dump the whole table.
		limit: apiListLimit
	})
).refine((query) => !query.month || !!query.year, {
	message: 'year is required when month is given',
	path: ['year']
});
