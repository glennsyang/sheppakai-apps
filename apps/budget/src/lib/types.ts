import type { UserWithRole } from 'better-auth/plugins';
import type { Component } from 'svelte';

import type { auth } from '#lib/server/auth.js';
import type { QueryRow } from '#lib/server/db/queries/factory.js';
import type { sessionQueries } from '#lib/server/db/queries/index.js';
import type { adminOwnerRelation, ownerRelation } from '#lib/server/db/queries/owner.js';
import type { RecleanDue } from '#lib/utils/windowCleaningStats.js';

export interface BaseModalProps<T> {
	open: boolean;

	initialData?: Partial<T>;

	isEditing?: boolean;
}

export type User = typeof auth.$Infer.Session.user;

export type AdminSessionSummary = Awaited<
	ReturnType<typeof sessionQueries.findSummariesByUserIds>
>[number];

export type UserWithSessions = UserWithRole & {
	envAdmin: boolean;
	sessions: AdminSessionSummary[];
};

export type Category = QueryRow<'category'>;

export type Expense = QueryRow<'expense', { category: true; user: typeof ownerRelation }>;

export type Budget = QueryRow<'budget', { category: true; user: typeof ownerRelation }>;

/**
 * Built only by `#lib/server/budgets/category-status.js`; components never recompute it. `over` and
 * `near` need a Budget above zero.
 */
export type CategoryStatusState = 'over' | 'near' | 'ok' | 'unbudgeted' | 'empty';

export type CategoryStatus = {
	categoryId: string;
	categoryName: string;
	budgeted: number;
	spent: number;
	overBy: number;
	pctUsed: number;
	state: CategoryStatusState;
};

export type RecurringBill = QueryRow<'recurringBill', { user: typeof ownerRelation }> & {
	paid: boolean;
};

export type UpcomingBill<B = RecurringBill> = {
	bill: B;
	dueDate: string;
	daysUntilDue: number;
	overdue: boolean;
};

export type Income = QueryRow<'income'>;

export type SavingsAccount = QueryRow<'savingsAccount', { user: typeof ownerRelation }>;

export type SavingsGoal = QueryRow<'savingsGoal', { user: typeof ownerRelation }>;

export type ArchivedSavingsGoal = QueryRow<'savingsGoal', { user: typeof adminOwnerRelation }>;

export type SavingsGoalStatus = SavingsGoal['status'];

export type SavingsGoalWithProgress = SavingsGoal & {
	currentAmount: number;
	percentage: number;
};

export type SavingsGoalWithEta = SavingsGoalWithProgress & {
	/** Averaged over the last 6 months, or since the first contribution if newer. */
	monthlyRate: number;
	/** `YYYY-MM-DD`; null when finished, inactive or without recent contributions. */
	etaDate: string | null;
	onTrack: boolean | null;
};

export type ForecastRange = { low: number; mid: number; high: number };

export type MonthEndForecast = {
	dailyRate: number;
	discretionaryEnd: ForecastRange;
	totalEnd: number;
	/** Larger of this month's income and the previous 3 months' average. */
	expectedIncome: number;
	net: ForecastRange;
	/** Under 4 means no band (low = mid = high). */
	baselineWeeks: number;
};

export type CashFlow = {
	status: 'past' | 'current' | 'future';
	daysInMonth: number;
	daysElapsed: number;
	/** Counts today; 0 for a past month. */
	daysRemaining: number;
	safeToSpend: {
		remaining: number;
		perDay: number;
	};
	budgetLeftPerDay: number;
	forecast: MonthEndForecast | null;
};

export type Contribution = QueryRow<'contribution', { goal: true; user: typeof ownerRelation }>;

export type ChartData = {
	date: Date;
	/** `null` for a month that hasn't happened yet: the spent line stops before it. */
	actual: number | null;
	planned: number;
};

export type MonthlySpentChartData = {
	month: string;
	spent: number;
	budget?: number;
	overbudget: number;
};

export type TimeRangeInOutData = {
	month: string;
	monthKey: string;
	in: number;
	out: number;
	budgeted?: number;
};

export type SpendingBreakdownData = {
	category: string;
	categoryId: string | null;
	amount: number;
	color: string;
};

export type ExcludedSpendCategory = {
	categoryId: string | null;
	categoryName: string;
	amount: number;
};

export type ExcludedExpense = {
	id: string;
	date: string;
	payee: string;
	notes: string;
	amount: number;
	categoryName: string;
};

export type SpendingSpike = {
	categoryId: string;
	categoryName: string;
	currentAmount: number;
	trailingAverage: number;
	percentOver: number;
};

export type MonthlyNetflowData = {
	month: string;
	net: number;
};

export type WindowCleaningCustomer = QueryRow<
	'windowCleaningCustomer',
	{ user: typeof ownerRelation }
>;

export type DeletedWindowCleaningCustomer = QueryRow<
	'windowCleaningCustomer',
	{ user: typeof adminOwnerRelation }
>;

export type WindowCleaningJob = QueryRow<
	'windowCleaningJob',
	{ customer: true; user: typeof ownerRelation }
>;

export type WindowCleaningCustomerWithStats = WindowCleaningCustomer & {
	jobs: WindowCleaningJob[];
	totalEarned: number;
	lastJobDate: string | null;
	hourlyRate: number | null;
	tipPct: number | null;
	reclean: RecleanDue | null;
	overdue: boolean;
};

export type SidebarData = {
	navMain: {
		title: string;
		url?: string;
		icon?: Component;
		items?: { title: string; url: string }[];
	}[];
	navSavings: { title: string; url: string; icon?: Component }[];
	navReceipts: { title: string; url: string; icon?: Component }[];
	navWindows: { title: string; url: string; icon?: Component }[];
	navSetup: {
		title: string;
		url: string;
		icon?: Component;
		adminOnly?: boolean;
	}[];
};
