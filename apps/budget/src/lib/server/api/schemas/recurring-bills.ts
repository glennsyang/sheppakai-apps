import { z } from 'zod';

export const apiMarkRecurringBillPaidSchema = z.object({
	paid: z.boolean()
});
