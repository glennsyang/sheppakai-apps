import { getContext, setContext } from 'svelte';

import type { SavingsGoal, WindowCleaningCustomerWithStats } from '#lib/types.js';

/** Typed, symbol-keyed set/get context helpers; `contextName` names the symbol and the error. */
export function createContext<T>(contextName: string) {
	const KEY = Symbol(contextName);

	return {
		set(value: T): void {
			setContext(KEY, value);
		},

		/** Throws when no parent set the context. */
		get(): T {
			const context = getContext<T | undefined>(KEY);

			if (!context) {
				throw new Error(
					`${contextName} context not found. Ensure the context is set in a parent component.`
				);
			}

			return context;
		}
	};
}

export interface ContributionSuccessPayload {
	goalId: string;
	amount: number;
	previousGoalId?: string;
	previousAmount?: number;
}

export const savingsGoalsContext = createContext<() => SavingsGoal[]>('savingsGoals');
export const contributionSuccessContext =
	createContext<(payload: ContributionSuccessPayload) => void>('onContributionSuccess');
export const openCustomerSheetContext =
	createContext<(customer: WindowCleaningCustomerWithStats) => void>('openCustomerSheet');
