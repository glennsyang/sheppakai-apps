import { ApiWriteError } from '@sheppakai/shared/api-write';
import type { z } from 'zod';

export function validated<T>(schema: z.ZodType<T>, input: unknown): T {
	const parsed = schema.safeParse(input);
	if (parsed.success) return parsed.data;
	throw invalid(parsed.error.issues.map((issue) => issue.message).join('; '));
}

export const invalid = (message: string) => new ApiWriteError('validation_failed', message, 400);
