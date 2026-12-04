import { dec } from '#lib/decimal.js';
import { summarizeDividends } from '#lib/dividends.js';

import { transactionQueries } from './db/queries';

/**
 * The Dividends tab for the user as of `today` (`YYYY-MM-DD`): every Dividend, newest first, with
 * its net amount in CAD at its own FX rate (ADR 0001), and the monthly and period totals.
 */
export function dividendsForUser(userId: string, today: string) {
	const rows = transactionQueries.dividendsByUserId(userId).map(({ fxRate, ...row }) => ({
		...row,
		cad: dec(row.amount).times(fxRate).toString()
	}));
	return { rows, ...summarizeDividends(rows, today) };
}
