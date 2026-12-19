import { ApiWriteError } from '@sheppakai/shared/api-write';
import type { z } from 'zod';

/** Parses a body merged with stored values; throws the 400 the request's own body would get. */
export function validated<T>(schema: z.ZodType<T>, input: unknown): T {
	const parsed = schema.safeParse(input);
	if (parsed.success) return parsed.data;
	throw invalid(parsed.error.issues.map((issue) => issue.message).join('; '));
}

/** The 400 for a body that is wrong for the record it changes. */
export const invalid = (message: string) => new ApiWriteError('validation_failed', message, 400);
