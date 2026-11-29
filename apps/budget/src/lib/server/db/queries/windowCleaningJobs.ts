import { and, desc, eq } from 'drizzle-orm';

import type { WindowCleaningJob } from '#lib/types.js';

import { windowCleaningJob } from '../schema';
import { dateInRange } from '../utils';
import { createQueryBuilder } from './factory';
import { ownerRelation } from './owner';

const baseBuilder = createQueryBuilder({
	tableName: 'windowCleaningJob',
	defaultRelations: { customer: true, user: ownerRelation },
	defaultOrderBy: [desc(windowCleaningJob.jobDate)]
});

export const windowCleaningJobQueries = {
	...baseBuilder,

	// Find all jobs across all customers, date-sorted
	findAll: async (): Promise<WindowCleaningJob[]> => {
		return baseBuilder.findAll();
	},

	// Find jobs for a specific customer
	findByCustomer: async (customerId: string): Promise<WindowCleaningJob[]> => {
		return baseBuilder.findAll({
			where: eq(windowCleaningJob.customerId, customerId)
		});
	},

	// Find jobs within a month/year
	findByMonth: async (month: number, year: number): Promise<WindowCleaningJob[]> => {
		const paddedMonth = String(month).padStart(2, '0');
		const startDate = `${year}-${paddedMonth}-01`;
		const lastDay = new Date(year, month, 0).getDate();
		const endDate = `${year}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`;

		return baseBuilder.findAll({
			where: and(...dateInRange(windowCleaningJob.jobDate, startDate, endDate))
		});
	},

	// Find jobs within a year
	findByYear: async (year: number): Promise<WindowCleaningJob[]> => {
		const safeYear = Math.trunc(year);
		if (!Number.isFinite(safeYear) || safeYear < 1 || safeYear > 9999) {
			throw new Error(`Invalid year: ${year}`);
		}
		const startDate = `${safeYear}-01-01`;
		const endDate = `${safeYear}-12-31`;
		return baseBuilder.findAll({
			where: and(...dateInRange(windowCleaningJob.jobDate, startDate, endDate))
		});
	}
};
