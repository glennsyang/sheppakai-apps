import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

import { expenseSchema } from '#lib/formSchemas/index.js';

// Reuses the field rules (amount positivity, payee/notes length, date format) the form
// action already validates against, so the API and the UI can't drift on what counts as
// a valid expense. `id` is server-generated, never accepted from the client.
export const apiCreateExpenseSchema = expenseSchema.omit({ id: true });

export const apiExpenseListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		categoryId: z.string().min(1).optional(),
		// Bounds the no-date-range case so a bare GET can't dump the whole table.
		limit: apiListLimit
	})
);
