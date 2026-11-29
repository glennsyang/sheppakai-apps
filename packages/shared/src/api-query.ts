import { z } from 'zod';

/**
 * The common `/api/v1` query parameters from `docs/API_CONVENTIONS.md`, defined once so every app
 * answers them the same way.
 */

/** A `YYYY-MM-DD` date. */
export const apiDate = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (use YYYY-MM-DD)');

/** The page size of a list endpoint: 1–200, default 50. Coerced from the query string. */
export const apiListLimit = z.coerce.number().int().min(1).max(200).default(50);

/**
 * Refuses a query with only one of `startDate` / `endDate`, which an endpoint would otherwise
 * have to ignore or guess at.
 */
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
