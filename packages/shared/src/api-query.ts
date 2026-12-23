import { z } from 'zod';

export const apiDate = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (use YYYY-MM-DD)');

export const apiListLimit = z.coerce.number().int().min(1).max(200).default(50);

export function withPairedDateRange<
	T extends z.ZodType<{ startDate?: string | undefined; endDate?: string | undefined }>
>(schema: T) {
	return schema.refine(
		(query) => (query.startDate === undefined) === (query.endDate === undefined),
		{
			message: 'startDate and endDate must be given together',
			path: ['startDate']
		}
	);
}
