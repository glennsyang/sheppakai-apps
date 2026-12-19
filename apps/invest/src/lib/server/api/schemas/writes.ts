import { z } from 'zod';

import {
	createAccountSchema,
	createAlertSchema,
	createSplitSchema,
	createWatchSchema,
	pickSecuritySchema,
	setCashStartSchema,
	updateWatchSchema
} from '#lib/formSchemas/index.js';
import { CASH_TRANSACTION_TYPES, TRADE_TYPES, TRANSACTION_TYPES } from '#lib/transactions.js';

// Bodies of the `/api/v1` writes. Each says which fields a route takes and how JSON spells them,
// then hands over to the form schema, so the rules on a value are the web forms' own. Unknown
// fields are refused: a misspelt one in a PATCH would otherwise change nothing and answer 200.

const text = (field: string) => z.string(`${field} must be a string`);

/** A decimal as a string or a plain JSON number; the form schemas take strings. */
const decimal = (field: string) =>
	z
		.union([z.string(), z.number()], `${field} must be a number or a decimal string`)
		.transform(String);

/** `null` clears the value, which a form sends as an empty string. */
const clearable = <T extends z.ZodType<string>>(field: T) =>
	field.nullable().transform((value) => value ?? '');

const note = clearable(text('note'));

/** A PATCH body: any of `shape`'s fields, at least one. */
const patch = <T extends z.ZodRawShape>(shape: T) =>
	z
		.strictObject(shape)
		.partial()
		.refine((body) => Object.keys(body).length > 0, 'Send at least one field to change');

const accountFields = {
	name: text('name').pipe(createAccountSchema.shape.name),
	type: createAccountSchema.shape.type,
	baseCurrency: createAccountSchema.shape.baseCurrency
};

export const apiCreateAccount = z.strictObject(accountFields);
export const apiUpdateAccount = patch(accountFields);

export const apiCashStart = z
	.strictObject({ date: text('date'), amount: decimal('amount') })
	.pipe(setCashStartSchema.omit({ id: true }));

const transactionBase = {
	date: text('date'),
	accountId: text('accountId'),
	note: note.default('')
};
const securityTransactionBase = {
	...transactionBase,
	securityId: text('securityId'),
	fxRate: decimal('fxRate').optional()
};

/**
 * A Transaction of any type. Its values are checked by the form schema of its type in
 * `transaction-writes.ts`, once a PATCH is merged and a missing FX rate looked up.
 */
export const apiTransaction = z.discriminatedUnion(
	'type',
	[
		z.strictObject({
			...securityTransactionBase,
			type: z.enum(TRADE_TYPES),
			quantity: decimal('quantity'),
			price: decimal('price'),
			commission: decimal('commission').default('')
		}),
		z.strictObject({
			...securityTransactionBase,
			type: z.literal('dividend'),
			amount: decimal('amount'),
			withholdingTax: decimal('withholdingTax').default('')
		}),
		z.strictObject({
			...transactionBase,
			type: z.enum(CASH_TRANSACTION_TYPES),
			amount: decimal('amount')
		})
	],
	`type must be one of ${TRANSACTION_TYPES.join(', ')}`
);

/** `allowDuplicate` sits beside the Transaction's own fields, so it is taken off first. */
export const apiCreateTransaction = z
	.looseObject({ allowDuplicate: z.boolean('allowDuplicate must be true or false').default(false) })
	.transform(({ allowDuplicate, ...transaction }) => ({ allowDuplicate, transaction }))
	.pipe(z.object({ allowDuplicate: z.boolean(), transaction: apiTransaction }));

export const apiUpdateTransaction = patch({
	type: z.enum(TRANSACTION_TYPES, `type must be one of ${TRANSACTION_TYPES.join(', ')}`),
	date: text('date'),
	accountId: text('accountId'),
	securityId: text('securityId'),
	quantity: decimal('quantity'),
	price: decimal('price'),
	commission: decimal('commission'),
	amount: decimal('amount'),
	withholdingTax: decimal('withholdingTax'),
	fxRate: decimal('fxRate'),
	note
});

/** The fields search answers, so a result can be posted back as it is. */
export const apiCreateSecurity = z
	.strictObject({
		ticker: text('ticker'),
		market: pickSecuritySchema.shape.market,
		name: text('name'),
		type: pickSecuritySchema.shape.type,
		currency: pickSecuritySchema.shape.currency,
		isin: clearable(text('isin')).optional()
	})
	.pipe(pickSecuritySchema);

const splitRatio = {
	exDate: text('exDate'),
	numerator: decimal('numerator'),
	denominator: decimal('denominator')
};

export const apiCreateSplit = z
	.strictObject({ securityId: text('securityId'), ...splitRatio })
	.pipe(createSplitSchema);
export const apiUpdateSplit = patch(splitRatio);

const watchFields = {
	targetPrice: clearable(decimal('targetPrice')),
	note
};

export const apiCreateWatch = z
	.strictObject({
		securityId: text('securityId'),
		targetPrice: watchFields.targetPrice.default(''),
		note: note.default(''),
		alsoAlert: z.boolean('alsoAlert must be true or false').default(false)
	})
	.pipe(createWatchSchema);
export const apiUpdateWatch = patch({
	targetPrice: watchFields.targetPrice.pipe(updateWatchSchema.shape.targetPrice),
	note: note.pipe(updateWatchSchema.shape.note)
});

export const apiCreateAlert = z
	.strictObject({
		securityId: text('securityId'),
		direction: createAlertSchema.shape.direction,
		price: decimal('price')
	})
	.pipe(createAlertSchema);
