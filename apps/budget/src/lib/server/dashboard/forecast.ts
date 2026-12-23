import type { ForecastRange, MonthEndForecast, SavingsGoalStatus } from '#lib/types.js';

const DAY_MS = 86_400_000;
const AVG_DAYS_PER_MONTH = 30.44;

const BASELINE_WEEKS = 13;
const MIN_BASELINE_WEEKS = 4;
const GOAL_RATE_MONTHS = 6;

type DatedAmount = { date: string; amount: number };

function toDayNumber(date: string): number {
	const [year, month, day] = date.slice(0, 10).split('-').map(Number);
	return Date.UTC(year, month - 1, day) / DAY_MS;
}

function fromDayNumber(dayNumber: number): string {
	return new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
	return fromDayNumber(toDayNumber(date) + days);
}

export function getBaselineRange(monthStart: string): { startDate: string; endDate: string } {
	return {
		startDate: addDays(monthStart, -BASELINE_WEEKS * 7),
		endDate: addDays(monthStart, -1)
	};
}

export function getGoalRateWindowStart(today: string): string {
	return addDays(today, -Math.round(GOAL_RATE_MONTHS * AVG_DAYS_PER_MONTH));
}

/**
 * Weeks before the first expense are dropped so a new account isn't averaged against empty history.
 */
export function weeklyTotals(rows: DatedAmount[], monthStart: string): number[] {
	const windowStart = toDayNumber(monthStart) - BASELINE_WEEKS * 7;
	const totals = Array.from({ length: BASELINE_WEEKS }, () => 0);
	let firstWeek = BASELINE_WEEKS;

	for (const row of rows) {
		const week = Math.floor((toDayNumber(row.date) - windowStart) / 7);
		if (week < 0 || week >= BASELINE_WEEKS) continue;
		totals[week] += row.amount;
		firstWeek = Math.min(firstWeek, week);
	}

	return totals.slice(firstWeek);
}

function percentile(sorted: number[], p: number): number {
	const index = (sorted.length - 1) * p;
	const lower = Math.floor(index);
	const upper = Math.ceil(index);
	return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

function average(values: number[]): number {
	return values.length > 0 ? values.reduce((acc, v) => acc + v, 0) / values.length : 0;
}

export interface MonthEndForecastInput {
	baselineExpenses: DatedAmount[];
	monthStart: string;
	daysInMonth: number;
	currentDay: number;
	discretionarySpent: number;
	recurringBillsMonthlyTotal: number;
	incomeThisMonth: number;
	previousMonthsIncome: number[];
}

/**
 * Blends this month's pace with the baseline, weighted by days elapsed, so day 2 isn't driven by
 * one purchase.
 */
export function computeMonthEndForecast({
	baselineExpenses,
	monthStart,
	daysInMonth,
	currentDay,
	discretionarySpent,
	recurringBillsMonthlyTotal,
	incomeThisMonth,
	previousMonthsIncome
}: MonthEndForecastInput): MonthEndForecast {
	const day = Math.min(Math.max(currentDay, 1), daysInMonth);
	const daysRemaining = daysInMonth - day;
	const thisMonthRate = discretionarySpent / day;
	const weeks = weeklyTotals(baselineExpenses, monthStart);

	let rate = { low: thisMonthRate, mid: thisMonthRate, high: thisMonthRate };
	if (weeks.length >= MIN_BASELINE_WEEKS) {
		const weight = day / daysInMonth;
		const mid = weight * thisMonthRate + (1 - weight) * (average(weeks) / 7);
		const sorted = [...weeks].sort((a, b) => a - b);
		rate = {
			low: Math.min(percentile(sorted, 0.25) / 7, mid),
			mid,
			high: Math.max(percentile(sorted, 0.75) / 7, mid)
		};
	}

	const discretionaryEnd: ForecastRange = {
		low: discretionarySpent + rate.low * daysRemaining,
		mid: discretionarySpent + rate.mid * daysRemaining,
		high: discretionarySpent + rate.high * daysRemaining
	};
	const totalEnd = discretionaryEnd.mid + recurringBillsMonthlyTotal;
	const expectedIncome = Math.max(incomeThisMonth, average(previousMonthsIncome));

	return {
		dailyRate: rate.mid,
		discretionaryEnd,
		totalEnd,
		expectedIncome,
		net: {
			low: expectedIncome - discretionaryEnd.high - recurringBillsMonthlyTotal,
			mid: expectedIncome - totalEnd,
			high: expectedIncome - discretionaryEnd.low - recurringBillsMonthlyTotal
		},
		baselineWeeks: weeks.length
	};
}

export interface GoalEtaInput {
	status: SavingsGoalStatus;
	currentAmount: number;
	targetAmount: number;
	targetDate: string | null;
	recentContributions: number;
	firstContributionDate: string | null;
	today: string;
}

interface GoalEta {
	monthlyRate: number;
	etaDate: string | null;
	onTrack: boolean | null;
}

export function computeGoalEta({
	status,
	currentAmount,
	targetAmount,
	targetDate,
	recentContributions,
	firstContributionDate,
	today
}: GoalEtaInput): GoalEta {
	let monthlyRate = 0;
	if (firstContributionDate) {
		const monthsSinceFirst =
			(toDayNumber(today) - toDayNumber(firstContributionDate)) / AVG_DAYS_PER_MONTH;
		monthlyRate = recentContributions / Math.min(Math.max(monthsSinceFirst, 1), GOAL_RATE_MONTHS);
	}

	if (status !== 'active' || currentAmount >= targetAmount) {
		return { monthlyRate, etaDate: null, onTrack: null };
	}

	const target = targetDate ? targetDate.slice(0, 10) : null;
	if (monthlyRate <= 0) {
		return { monthlyRate: 0, etaDate: null, onTrack: target ? false : null };
	}

	const monthsNeeded = (targetAmount - currentAmount) / monthlyRate;
	const etaDate = addDays(today, Math.ceil(monthsNeeded * AVG_DAYS_PER_MONTH));
	return { monthlyRate, etaDate, onTrack: target ? etaDate <= target : null };
}
