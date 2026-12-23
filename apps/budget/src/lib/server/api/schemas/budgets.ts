import { z } from 'zod';

// `year` is required so a bare GET can't dump the whole table.
export const apiBudgetsQuerySchema = z
	.object({
		month: z.coerce.number().int().min(1).max(12).optional(),
		year: z.coerce.number().int().min(2000).max(2100).optional()
	})
	.refine((query) => query.year !== undefined, {
		message: 'year is required',
		path: ['year']
	});
