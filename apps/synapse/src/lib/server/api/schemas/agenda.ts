import { apiDate } from '@sheppakai/shared/api-query';
import { z } from 'zod';

/** `date` defaults to today (Pacific) in the handler, so it stays optional here. */
export const apiAgendaQuerySchema = z.object({
	date: apiDate.optional()
});
