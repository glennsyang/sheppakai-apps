import type { ChartData } from '#lib/types.js';
import { getCurrentAppMonthYear, padMonth } from '#lib/utils/dates.js';

type MonthTotals = { monthKey: string; out: number; budgeted?: number };

function monthKeyToUtcDate(monthKey: string): Date {
	const [year, month] = monthKey.split('-').map(Number);
	return new Date(Date.UTC(year, month - 1, 1));
}

/**
 * Total Spent against Total Budgeted per month. Months after `currentMonthKey` have no spending
 * yet, so their spent point is `null` and the line ends at the current month.
 */
export function toBudgetVsSpentSeries(rows: MonthTotals[], currentMonthKey: string): ChartData[] {
	return rows.map((row) => ({
		date: monthKeyToUtcDate(row.monthKey),
		actual: row.monthKey > currentMonthKey ? null : row.out,
		planned: row.budgeted ?? 0
	}));
}

/** The current month in the app time zone, as a `YYYY-MM` key. */
export function getCurrentAppMonthKey(now: Date = new Date()): string {
	const { month, year } = getCurrentAppMonthYear(now);
	return `${year}-${padMonth(month)}`;
}

function toMonthKeyUtc(date: Date): string {
	return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * What the average spend is rated against: the last month's budget (one Category on the Budget
 * page) or the average Total Budgeted over the same finished months (the yearly dashboard).
 */
export type AverageComparison = 'latestBudget' | 'averageBudget';

type BudgetVsSpentStats = {
	/** Change between the last two finished months; `null` without both, or after a $0 month. */
	trend: { percent: number; direction: 'up' | 'down'; month: Date; previousMonth: Date } | null;
	/** Average spend over finished months that had spending. */
	averageSpent: number | null;
	averageTone: 'under' | 'over' | 'neutral';
};

/** Footer numbers for a spent-vs-budgeted chart. The current month is never finished. */
export function budgetVsSpentStats(
	series: ChartData[],
	currentMonthKey: string,
	compareTo: AverageComparison
): BudgetVsSpentStats {
	const finished = series.filter(
		(p): p is ChartData & { actual: number } =>
			p.actual !== null && toMonthKeyUtc(p.date) < currentMonthKey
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
