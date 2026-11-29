import { apiDate, apiListLimit } from '@sheppakai/shared/api-query';
import { z } from 'zod';

const timeString = z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format (use HH:MM)');

export const apiCreateVisitSchema = z.object({
	personId: z.string().min(1, 'personId is required'),
	date: apiDate,
	time: timeString.optional(),
	companions: z.array(z.string().min(1)).optional(),
	notes: z.string().optional(),
	followUpDate: apiDate.optional()
});

export const apiUpdateVisitSchema = z.object({
	date: apiDate.optional(),
	time: timeString.nullable().optional(),
	companions: z.array(z.string().min(1)).nullable().optional(),
	notes: z.string().nullable().optional(),
	followUpDate: apiDate.nullable().optional()
});

export const apiVisitListQuerySchema = z.object({
	personId: z.string().min(1).optional(),
	limit: apiListLimit
});

export type ApiCreateVisitInput = z.infer<typeof apiCreateVisitSchema>;
export type ApiUpdateVisitInput = z.infer<typeof apiUpdateVisitSchema>;
