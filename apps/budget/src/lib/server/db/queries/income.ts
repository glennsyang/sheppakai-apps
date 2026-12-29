import { and, asc, desc } from 'drizzle-orm';

import type { Income } from '#lib/types.js';

import { income } from '../schema';
import { dateInRange } from '../utils';
import { createQueryBuilder } from './factory';

const baseBuilder = createQueryBuilder({
	tableName: 'income',
	defaultOrderBy: [asc(income.date)]
});

export const incomeQueries = {
	...baseBuilder,

	findByDateRange: async (startDate: string, endDate: string): Promise<Income[]> => {
		return baseBuilder.findAll({
			where: and(...dateInRange(income.date, startDate, endDate))
		});
	},

	findByMonth: async (month: number, year: number): Promise<Income[]> => {
		const paddedMonth = String(month).padStart(2, '0');
		const startDate = `${year}-${paddedMonth}-01`;
		const lastDay = new Date(year, month, 0).getDate();
		const endDate = `${year}-${paddedMonth}-${lastDay}`;
		return incomeQueries.findByDateRange(startDate, endDate);
	},

	findByYear: async (year: number): Promise<Income[]> => {
		return incomeQueries.findByDateRange(`${year}-01-01`, `${year}-12-31`);
	},

	/** Newest first, so the limit drops the oldest. */
	findRecent: async (limit: number): Promise<Income[]> => {
		return baseBuilder.findAll({ orderBy: [desc(income.date)], limit });
	}
};
