import { z } from 'zod';

import { dec, FX_RATE_DP, parseDecimal, PRICE_DP, QUANTITY_DP } from '../decimal';
import { TRANSACTION_NOTE_MAX, TRANSACTION_TYPES } from '../transactions';

/**
 * A plain decimal string with at most `dp` places, kept as a string (never a float). `positive`
 * refuses zero; a blank `optional` field passes as `''` and is stored as zero.
 */
function decimalField(label: string, dp: number, { positive = true, optional = false } = {}) {
	return z
		.string()
		.trim()
		.superRefine((value, ctx) => {
			if (value === '') {
				if (!optional) ctx.addIssue({ code: 'custom', message: `Enter the ${label}` });
				return;
			}
			const parsed = parseDecimal(value, dp);
			if (parsed === null) {
				ctx.addIssue({
					code: 'custom',
					message: `Enter the ${label} as a number with at most ${dp} decimal places`
				});
			} else if (positive && !dec(parsed).gt(0)) {
				ctx.addIssue({ code: 'custom', message: `The ${label} must be more than zero` });
			}
		});
}

const isoDate = z
	.string()
	.trim()
	.refine(
		(value) =>
			/^\d{4}-\d{2}-\d{2}$/.test(value) &&
			new Date(`${value}T00:00:00Z`).toISOString().startsWith(value),
		'Enter a date'
	);

export const createTransactionSchema = z.object({
	type: z.enum(TRANSACTION_TYPES, { error: 'Choose buy or sell' }),
	date: isoDate,
	accountId: z.string().min(1, 'Choose an account'),
	securityId: z.string().min(1, 'Pick a security'),
	quantity: decimalField('quantity', QUANTITY_DP),
	price: decimalField('price per share', PRICE_DP, { positive: false }),
	commission: decimalField('commission', PRICE_DP, { positive: false, optional: true }),
	fxRate: decimalField('FX rate', FX_RATE_DP),
	note: z
		.string()
		.trim()
		.max(TRANSACTION_NOTE_MAX, `Keep it to ${TRANSACTION_NOTE_MAX} characters or fewer`)
});

const transactionId = z.string().min(1, 'Transaction ID is required');

export const updateTransactionSchema = createTransactionSchema.extend({ id: transactionId });

export const deleteTransactionSchema = z.object({ id: transactionId });
