import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

export const apiCreateJournalSchema = z.object({
	date: apiDate,
	content: z.string().min(1, 'Content is required'),
	location: z.string().optional(),
	weatherTemp: z.number().optional(),
	weatherCondition: z.string().optional()
});

export const apiUpdateJournalSchema = z.object({
	date: apiDate.optional(),
	content: z.string().min(1, 'Content is required').optional(),
	location: z.string().nullable().optional(),
	weatherTemp: z.number().nullable().optional(),
	weatherCondition: z.string().nullable().optional()
});

export const apiJournalListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		content: z.string().optional(),
		limit: apiListLimit
	})
);

export type ApiCreateJournalInput = z.infer<typeof apiCreateJournalSchema>;
export type ApiUpdateJournalInput = z.infer<typeof apiUpdateJournalSchema>;
