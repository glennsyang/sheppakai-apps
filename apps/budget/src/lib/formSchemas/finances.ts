import { z } from 'zod';

import type { RecurringBill, Expense } from '#lib/types.js';
import { getAppTodayDate } from '#lib/utils/dates.js';

export const expenseSchema = z.object({
	id: z.string().optional(),
	amount: z.number().positive('Amount must be positive'),
	payee: z.string().min(1, 'Payee is required').max(100, 'Payee must be at most 100 characters'),
	notes: z.string().min(1, 'Notes are required').max(800, 'Notes must be at most 800 characters'),
	date: z
		.string()
		.min(1, 'Date is required')
		.regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
	gstAmount: z.number().optional(),
	excludedFromBudget: z.boolean().default(false),
	categoryId: z.string().min(1, 'Category is required')
});

/**
 * What a receipt scan returns: the AI provider's extraction, used to prefill the expense
 * form. Both providers (src/lib/server/receipt-scan) must produce this shape.
 */
export const receiptScanResultSchema = z.object({
	payee: z.string().trim().min(1).max(100),
	date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	total: z.number().positive(),
	gstAmount: z.number().min(0).nullable(),
	notes: z.string().trim().min(1).max(800),
	categoryId: z.string().nullable()
});

export const incomeSchema = z.object({
	id: z.string().optional(),
	name: z.string().min(1, 'Name is required').max(100, 'Name must be at most 100 characters'),
	description: z
		.string()
		.min(1, 'Description is required')
		.max(500, 'Description must be at most 500 characters'),
	date: z
		.string()
		.min(1, 'Date is required')
		.regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
	amount: z.number().positive('Amount must be positive')
});

export const recurringBillSchema = z
	.object({
		id: z.string().optional(),
		amount: z.number().positive('Amount must be positive'),
		description: z
			.string()
			.min(1, 'Description is required')
			.max(500, 'Description must be at most 500 characters'),
		merchant: z
			.string()
			.min(1, 'Merchant is required')
			.max(100, 'Merchant must be at most 100 characters'),
		cadence: z.enum(['Monthly', 'Yearly'], { error: 'Cadence is required' }),
		dueDay: z.number().int().min(1).max(31).nullable().optional(),
		dueMonth: z.number().int().min(1).max(12).nullable().optional()
	})
	.superRefine((data, ctx) => {
		if (data.cadence === 'Yearly' && data.dueDay && !data.dueMonth) {
			ctx.addIssue({
				code: 'custom',
				message: 'Due month is required for yearly cadence',
				path: ['dueMonth']
			});
		}
	});

/** Change one past month's amount for a recurring bill; that month only. */
export const pastAmountSchema = z.object({
	id: z.string().min(1, 'Recurring bill ID is required'),
	month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM'),
	// An emptied number input binds to null; name the problem instead of Zod's type message.
	amount: z.number({ error: 'Amount is required' }).positive('Amount must be positive')
});

export const togglePaidSchema = z.object({
	id: z.string().min(1, 'Recurring bill ID is required'),
	paid: z.boolean()
});

export function toExpenseFormData(t: Expense): z.input<typeof expenseSchema> {
	return {
		id: t.id,
		amount: t.amount,
		payee: t.payee,
		notes: t.notes,
		date: t.date,
		gstAmount: t.gstAmount ?? undefined,
		excludedFromBudget: t.excludedFromBudget,
		categoryId: t.category?.id ?? ''
	};
}

/** A fresh, unsaved copy of `t` for the Duplicate action: no id, dated today. */
export function toDuplicateExpenseFormData(t: Expense): z.input<typeof expenseSchema> {
	return { ...toExpenseFormData(t), id: '', date: getAppTodayDate() };
}

export function toRecurringBillFormData(r: RecurringBill): z.input<typeof recurringBillSchema> {
	return {
		id: r.id,
		amount: r.amount,
		description: r.description,
		merchant: r.merchant,
		cadence: r.cadence,
		dueDay: r.dueDay,
		dueMonth: r.dueMonth
	};
}
