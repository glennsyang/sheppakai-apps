import { z } from 'zod';

export const idSchema = z.object({
	id: z.string().min(1, 'ID is required')
});
