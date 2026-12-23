import type { PresetType } from '#lib/server/budgets/category-history.js';
import { getDb } from '#lib/server/db/index.js';
import { budget } from '#lib/server/db/schema/index.js';

type SaveBudgetInput = {
	amount: number;
	month: string;
	year: string;
	categoryId: string;
	presetType?: PresetType | null;
};

/**
 * One Budget per category per month, whoever set it: saving over an existing one updates it and
 * keeps its `userId`.
 */
export function saveBudget(input: SaveBudgetInput, userId: string, now = new Date()) {
	const values = {
		amount: input.amount,
		presetType: input.presetType || null,
		updatedAt: now
	};

	getDb()
		.insert(budget)
		.values({
			...values,
			month: input.month,
			year: input.year,
			categoryId: input.categoryId,
			userId
		})
		.onConflictDoUpdate({
			target: [budget.categoryId, budget.year, budget.month],
			set: values
		})
		.run();
}
