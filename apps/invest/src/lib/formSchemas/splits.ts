import { z } from 'zod';

import { dec, parseDecimal, QUANTITY_DP } from '../decimal';
import { isoDate } from './transactions';

const splitId = z.string().min(1, 'Split ID is required');

const side = (label: string) =>
	z
		.string()
		.trim()
		.refine((value) => {
			const parsed = parseDecimal(value, QUANTITY_DP);
			return parsed !== null && dec(parsed).gt(0);
		}, `Enter the ${label} as a number more than zero`);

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

export const splitIdSchema = z.object({ id: splitId });
