import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

export const apiMeditationListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		limit: apiListLimit
	})
);
