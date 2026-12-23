import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

import { expenseSchema } from '#lib/formSchemas/index.js';

export const apiCreateExpenseSchema = expenseSchema.omit({ id: true });

export const apiExpenseListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		categoryId: z.string().min(1).optional(),
		// Bounds a bare GET so it can't dump the whole table.
		limit: apiListLimit
	})
);
