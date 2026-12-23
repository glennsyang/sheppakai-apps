import { computeMonthEndForecast } from '#lib/server/dashboard/forecast.js';
import type { CashFlow } from '#lib/types.js';
import { getMonthProgress } from '#lib/utils/dates.js';

export interface MonthTotals {
	month: number;
	year: number;
	monthStart: string;
	totalIncome: number;
	actualSpent: number;
	recurringBillsMonthlyTotal: number;
	plannedExpensesTotal: number;
}

export interface ForecastHistory {
	baselineExpenses: { date: string; amount: number }[];
	previousMonthsIncome: number[];
}

export function monthProgress(
	totals: MonthTotals,
	today: Date,
	history: ForecastHistory | null
): CashFlow {
	const period = getMonthProgress(totals.month, totals.year, today);
	const daysInMonth = period.totalUnits;
	const daysElapsed = period.elapsedUnits;
	// Today counts as a day left to spend in.
	const daysRemaining =
		period.status === 'current' ? daysInMonth - daysElapsed + 1 : daysInMonth - daysElapsed;
	const perDayDivisor = Math.max(daysRemaining, 1);

	const discretionarySpent = Math.max(0, totals.actualSpent - totals.recurringBillsMonthlyTotal);
	const remaining = totals.totalIncome - discretionarySpent - totals.recurringBillsMonthlyTotal;
	const budgetLeft = Math.max(0, totals.plannedExpensesTotal - totals.actualSpent);

	const forecast =
		period.status === 'current' && history
			? computeMonthEndForecast({
					...history,
					monthStart: totals.monthStart,
					daysInMonth,
					currentDay: daysElapsed,
					discretionarySpent,
					recurringBillsMonthlyTotal: totals.recurringBillsMonthlyTotal,
					incomeThisMonth: totals.totalIncome
				})
			: null;

	return {
		status: period.status,
		daysInMonth,
		daysElapsed,
		daysRemaining,
		safeToSpend: { remaining, perDay: Math.max(remaining, 0) / perDayDivisor },
		budgetLeftPerDay: budgetLeft / perDayDivisor,
		forecast
	};
}
