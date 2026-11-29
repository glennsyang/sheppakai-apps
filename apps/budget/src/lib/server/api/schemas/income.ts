import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

import { incomeSchema } from '#lib/formSchemas/index.js';

// Reuses the field rules the `income` form action already validates against, so the API
// and the UI can't drift on what counts as valid income. `id` is server-generated, never
// accepted from the client.
export const apiCreateIncomeSchema = incomeSchema.omit({ id: true });

export const apiIncomeListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		month: z.coerce.number().int().min(1).max(12).optional(),
		year: z.coerce.number().int().min(2000).max(2100).optional(),
		// Bounds the no-range case so a bare GET can't dump the whole table.
		limit: apiListLimit
	})
).refine((query) => !query.month || !!query.year, {
	message: 'year is required when month is given',
	path: ['year']
});
