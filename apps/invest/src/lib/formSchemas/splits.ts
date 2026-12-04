import { z } from 'zod';

import { dec, parseDecimal, QUANTITY_DP } from '../decimal';
import { isoDate } from './transactions';

const splitId = z.string().min(1, 'Split ID is required');

/** One side of a ratio: a positive decimal with at most 6 places. */
const side = (label: string) =>
	z
		.string()
		.trim()
		.refine((value) => {
			const parsed = parseDecimal(value, QUANTITY_DP);
			return parsed !== null && dec(parsed).gt(0);
		}, `Enter the ${label} as a number more than zero`);

/** A Split the user adds or corrects: `numerator` new shares for every `denominator` old ones. */
export const createSplitSchema = z
	.object({
		securityId: z.string().min(1, 'Pick a security'),
		exDate: isoDate,
		numerator: side('new shares'),
		denominator: side('old shares')
	})
	.refine(
		(v) =>
			parseDecimal(v.numerator, QUANTITY_DP) === null ||
			parseDecimal(v.denominator, QUANTITY_DP) === null ||
			!dec(v.numerator).eq(dec(v.denominator)),
		{ message: 'New and old shares can’t be the same', path: ['numerator'] }
	);

export const updateSplitSchema = createSplitSchema.safeExtend({ id: splitId });

/** Accepting, dismissing or deleting a Split. */
export const splitIdSchema = z.object({ id: splitId });
