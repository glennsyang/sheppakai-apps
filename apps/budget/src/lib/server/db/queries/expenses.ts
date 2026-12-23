import { and, desc, eq, isNotNull, ne, or, sql } from 'drizzle-orm';

import type { Expense } from '#lib/types.js';

import { getDb } from '../index';
import { expense } from '../schema';
import { dateInRange } from '../utils';
import { createQueryBuilder } from './factory';
import { ownerRelation } from './owner';

// Leading-wildcard LIKE can't use an index, so cap the work. If this is hit regularly, move to
// FTS5.
const SEARCH_RESULT_LIMIT = 200;

type CategoryMonthTotal = {
	categoryId: string;
	month: string;
	year: string;
	total: number;
};

const baseBuilder = createQueryBuilder({
	tableName: 'expense',
	defaultRelations: { category: true, user: ownerRelation },
	defaultOrderBy: [desc(expense.date)]
});

export const expenseQueries = {
	...baseBuilder,

	findByDateRange: async (startDate: string, endDate: string): Promise<Expense[]> => {
		return baseBuilder.findAll({
			where: and(...dateInRange(expense.date, startDate, endDate))
		});
	},

	findByDateRangeIncludedInBudget: async (
		startDate: string,
		endDate: string
	): Promise<Expense[]> => {
		return baseBuilder.findAll({
			where: and(
				...dateInRange(expense.date, startDate, endDate),
				eq(expense.excludedFromBudget, false)
			)
		});
	},

	findByDateRangeExcludedFromBudget: async (
		startDate: string,
		endDate: string
	): Promise<Expense[]> => {
		return baseBuilder.findAll({
			where: and(
				...dateInRange(expense.date, startDate, endDate),
				eq(expense.excludedFromBudget, true)
			)
		});
	},

	findByMonth: async (month: number, year: number): Promise<Expense[]> => {
		const paddedMonth = String(month).padStart(2, '0');
		const startDate = `${year}-${paddedMonth}-01`;
		const lastDay = new Date(year, month, 0).getDate();
		const endDate = `${year}-${paddedMonth}-${lastDay}`;
		return expenseQueries.findByDateRange(startDate, endDate);
	},

	findByCategory: async (
		categoryId: string,
		dateRange?: { start: string; end: string }
	): Promise<Expense[]> => {
		const where = dateRange
			? and(
					eq(expense.categoryId, categoryId),
					...dateInRange(expense.date, dateRange.start, dateRange.end)
				)
			: eq(expense.categoryId, categoryId);

		return baseBuilder.findAll({ where });
	},

	search: async (query: string): Promise<{ expenses: Expense[]; limitReached: boolean }> => {
		// Escape LIKE wildcards so user input stays literal.
		const escaped = query
			.replaceAll('\\', String.raw`\\`)
			.replaceAll('%', String.raw`\%`)
			.replaceAll('_', String.raw`\_`);
		const pattern = `%${escaped}%`;
		const expenses = await baseBuilder.findAll({
			where: or(
				sql`${expense.payee} LIKE ${pattern} ESCAPE '\\'`,
				sql`${expense.notes} LIKE ${pattern} ESCAPE '\\'`
			),
			limit: SEARCH_RESULT_LIMIT
		});
		return { expenses, limitReached: expenses.length >= SEARCH_RESULT_LIMIT };
	},

	findByDateRangeExcludingCategory: async (
		startDate: string,
		endDate: string,
		excludeCategoryId: string,
		requireGst: boolean = false
	): Promise<Expense[]> => {
		const conditions = [
			...dateInRange(expense.date, startDate, endDate),
			ne(expense.categoryId, excludeCategoryId)
		];

		if (requireGst) {
			conditions.push(isNotNull(expense.gstAmount), sql`${expense.gstAmount} > 0`);
		}

		return baseBuilder.findAll({ where: and(...conditions) });
	},

	sumByCategoryMonth: async (startDate: string, endDate: string): Promise<CategoryMonthTotal[]> => {
		return getDb()
			.select({
				categoryId: expense.categoryId,
				month: sql<string>`substr(${expense.date}, 6, 2)`,
				year: sql<string>`substr(${expense.date}, 1, 4)`,
				total: sql<number>`sum(${expense.amount})`
			})
			.from(expense)
			.where(
				and(...dateInRange(expense.date, startDate, endDate), eq(expense.excludedFromBudget, false))
			)
			.groupBy(expense.categoryId, sql`substr(${expense.date}, 1, 7)`)
			.all();
	}
};
