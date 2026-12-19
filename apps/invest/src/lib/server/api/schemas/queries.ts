import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

import { searchSecuritiesSchema } from '#lib/formSchemas/index.js';
import { TRANSACTION_TYPES } from '#lib/transactions.js';
import { rangeStart } from '#lib/value-chart.js';

const dateRange = { startDate: apiDate.optional(), endDate: apiDate.optional() };
const id = z.string().min(1);

export const apiTransactionListQuery = withPairedDateRange(
	z.object({
		...dateRange,
		accountId: id.optional(),
		securityId: id.optional(),
		type: z.enum(TRANSACTION_TYPES).optional(),
		limit: apiListLimit
	})
);

export const apiDividendListQuery = withPairedDateRange(
	z.object({ ...dateRange, limit: apiListLimit })
);

/** A daily series (closes, FX rates, value history): no row limit, the last year by default. */
export const apiSeriesQuery = withPairedDateRange(z.object(dateRange));

export const apiCouldBuyQuery = z.object({
	accountId: z.string('accountId is required').min(1, 'accountId is required'),
	securityId: z.string('securityId is required').min(1, 'securityId is required')
});

export const apiSecuritySearchQuery = z.object({
	q: z.string('q is required').pipe(searchSecuritiesSchema.shape.query)
});

type DateRange = { startDate?: string | undefined; endDate?: string | undefined };

/** The `rows` inside the range asked for; with none given, those of the year up to `today`. */
export function inSeriesRange<T extends { date: string }>(
	rows: T[],
	{ startDate, endDate }: DateRange,
	today: string
): T[] {
	const from = startDate ?? rangeStart('1Y', today) ?? '';
	const to = endDate ?? today;
	return rows.filter((row) => row.date >= from && row.date <= to);
}
