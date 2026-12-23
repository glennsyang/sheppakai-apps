import { z } from 'zod';

export const idSchema = z.object({
	id: z.string().trim().min(1, 'ID is required')
});

/**
 * For actions with no fields of their own: an empty schema still gives them a form to answer a
 * failure with.
 */
export const noFieldsSchema = z.object({});
