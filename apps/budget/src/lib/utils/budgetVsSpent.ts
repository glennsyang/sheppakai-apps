import type { ChartData } from '#lib/types.js';
import { monthKeyToUtcDate, utcDateToMonthKey } from '#lib/utils/dates.js';

type MonthTotals = { monthKey: string; out: number; budgeted?: number };

export function toBudgetVsSpentSeries(rows: MonthTotals[], currentMonthKey: string): ChartData[] {
	return rows.map((row) => ({
		date: monthKeyToUtcDate(row.monthKey),
		actual: row.monthKey > currentMonthKey ? null : row.out,
		planned: row.budgeted ?? 0
	}));
}

export type AverageComparison = 'latestBudget' | 'averageBudget';

type BudgetVsSpentStats = {
	trend: { percent: number; direction: 'up' | 'down'; month: Date; previousMonth: Date } | null;
	averageSpent: number | null;
	averageTone: 'under' | 'over' | 'neutral';
};

export function budgetVsSpentStats(
	series: ChartData[],
	currentMonthKey: string,
	compareTo: AverageComparison
): BudgetVsSpentStats {
	const finished = series.filter(
		(p): p is ChartData & { actual: number } =>
			p.actual !== null && utcDateToMonthKey(p.date) < currentMonthKey
	);

	let trend: BudgetVsSpentStats['trend'] = null;
	const [previous, latest] = finished.slice(-2);
	if (latest && previous && previous.actual !== 0) {
		const change = ((latest.actual - previous.actual) / previous.actual) * 100;
		trend = {
			percent: Math.abs(change),
			direction: change >= 0 ? 'up' : 'down',
			month: latest.date,
			previousMonth: previous.date
		};
	}

	const withSpending = finished.filter((p) => p.actual > 0);
	if (withSpending.length === 0) {
		return { trend, averageSpent: null, averageTone: 'neutral' };
	}
	const averageSpent = withSpending.reduce((sum, p) => sum + p.actual, 0) / withSpending.length;
	const budget =
		compareTo === 'latestBudget'
			? (series.at(-1)?.planned ?? 0)
			: withSpending.reduce((sum, p) => sum + p.planned, 0) / withSpending.length;
	const averageTone = budget === 0 ? 'neutral' : averageSpent < budget ? 'under' : 'over';

	return { trend, averageSpent, averageTone };
}
