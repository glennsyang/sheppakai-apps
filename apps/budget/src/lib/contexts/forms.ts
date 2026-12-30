import type { SuperValidated } from 'sveltekit-superforms';
import type { z } from 'zod';

import type {
	categorySchema,
	contributionSchema,
	incomeSchema,
	recurringBillSchema,
	restoreCustomerSchema,
	savingsAccountSchema,
	expenseSchema,
	unArchiveSchema,
	windowCleaningCustomerSchema,
	windowCleaningJobSchema
} from '#lib/formSchemas/index.js';

import { createContext } from './values';

function createFormContext<T extends Record<string, unknown>>(contextName: string) {
	return createContext<SuperValidated<T>>(contextName);
}

export const incomeFormContext = createFormContext<z.infer<typeof incomeSchema>>('incomeForm');
export const expenseFormContext = createFormContext<z.infer<typeof expenseSchema>>('expenseForm');
export const savingsAccountFormContext =
	createFormContext<z.infer<typeof savingsAccountSchema>>('savingsAccountForm');
export const categoryFormContext =
	createFormContext<z.infer<typeof categorySchema>>('categoryForm');
export const recurringBillFormContext =
	createFormContext<z.infer<typeof recurringBillSchema>>('recurringBillForm');
export const contributionFormContext =
	createFormContext<z.infer<typeof contributionSchema>>('contributionForm');
export const customerFormContext =
	createFormContext<z.infer<typeof windowCleaningCustomerSchema>>('customerForm');
export const jobFormContext = createFormContext<z.infer<typeof windowCleaningJobSchema>>('jobForm');
export const restoreCustomerFormContext =
	createFormContext<z.infer<typeof restoreCustomerSchema>>('restoreCustomerForm');
export const unArchiveFormContext =
	createFormContext<z.infer<typeof unArchiveSchema>>('unArchiveForm');
