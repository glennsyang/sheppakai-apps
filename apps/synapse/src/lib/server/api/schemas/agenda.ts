import { apiDate } from '@sheppakai/shared/api-query';
import { z } from 'zod';

export const apiAgendaQuerySchema = z.object({
	date: apiDate.optional()
});
