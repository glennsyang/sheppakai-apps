import { z } from 'zod';

import { AMOUNT_DP, dec, FX_RATE_DP, parseDecimal, PRICE_DP, QUANTITY_DP } from '../decimal';
import { CASH_TRANSACTION_TYPES, TRADE_TYPES, TRANSACTION_NOTE_MAX } from '../transactions';

/**
 * A plain decimal string with at most `dp` places, kept as a string (never a float). `positive`
 * refuses zero; a blank `optional` field passes as `''` and is stored as zero.
 */
export function decimalField(
	label: string,
	dp: number,
	{ positive = true, optional = false } = {}
) {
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

export const isoDate = z
	.string()
	.trim()
	.refine((value) => {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
		// An impossible month is an Invalid Date (toISOString would throw); an impossible day
		// rolls over into the next month.
		const parsed = new Date(`${value}T00:00:00Z`);
		return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
	}, 'Enter a date');

const note = z
	.string()
	.trim()
	.max(TRANSACTION_NOTE_MAX, `Keep it to ${TRANSACTION_NOTE_MAX} characters or fewer`);

const transactionId = z.string().min(1, 'Transaction ID is required');
const accountId = z.string().min(1, 'Choose an account');
const securityId = z.string().min(1, 'Pick a security');

/** A Buy or Sell. */
export const createTransactionSchema = z.object({
	type: z.enum(TRADE_TYPES, { error: 'Choose buy or sell' }),
	date: isoDate,
	accountId,
	securityId,
	quantity: decimalField('quantity', QUANTITY_DP),
	price: decimalField('price per share', PRICE_DP, { positive: false }),
	commission: decimalField('commission', PRICE_DP, { positive: false, optional: true }),
	fxRate: decimalField('FX rate', FX_RATE_DP),
	note
});

export const updateTransactionSchema = createTransactionSchema.extend({ id: transactionId });

/** A Dividend: the net amount received on its payment date, and any withholding tax (info only). */
export const createDividendSchema = z.object({
	date: isoDate,
	accountId,
	securityId,
	amount: decimalField('amount received', AMOUNT_DP),
	withholdingTax: decimalField('withholding tax', AMOUNT_DP, { positive: false, optional: true }),
	fxRate: decimalField('FX rate', FX_RATE_DP),
	note
});

export const updateDividendSchema = createDividendSchema.extend({ id: transactionId });

const cashTransactionFields = z.object({
	type: z.enum(CASH_TRANSACTION_TYPES, { error: 'Choose add, remove or set cash' }),
	date: isoDate,
	accountId,
	// A Deposit's or Withdrawal's size, or the Cash a Cash correction sets (zero allowed).
	amount: decimalField('amount', AMOUNT_DP, { positive: false }),
	note
});

/** Only a Cash correction may be zero: "Set cash to $0" is real, adding or removing $0 isn't. */
function refineCashAmount(
	value: { type: string; amount: string },
	ctx: z.RefinementCtx<{ type: string; amount: string }>
) {
	const parsed = parseDecimal(value.amount, AMOUNT_DP);
	if (value.type !== 'cash_correction' && parsed !== null && !dec(parsed).gt(0)) {
		ctx.addIssue({
			code: 'custom',
			path: ['amount'],
			message: 'The amount must be more than zero'
		});
	}
}

/**
 * Add cash (Deposit), Remove cash (Withdrawal) or Set cash to (Cash correction): a dated amount in
 * the Account's base currency.
 */
export const createCashTransactionSchema = cashTransactionFields.superRefine(refineCashAmount);

export const updateCashTransactionSchema = cashTransactionFields
	.extend({ id: transactionId })
	.superRefine(refineCashAmount);

export const deleteTransactionSchema = z.object({ id: transactionId });
