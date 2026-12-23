import type { Expense } from '#lib/types.js';

type ExpenseSummary = {
	monthlyTotal: number;
	yearlyTotal: number;
};

const countedTotal = (expenses: Expense[]) =>
	expenses.filter((t) => !t.excludedFromBudget).reduce((sum, t) => sum + t.amount, 0);

export function calculateExpenseSummary(
	monthlyExpenses: Expense[],
	yearlyExpenses: Expense[]
): ExpenseSummary {
	return { monthlyTotal: countedTotal(monthlyExpenses), yearlyTotal: countedTotal(yearlyExpenses) };
}
