import { dec } from '#lib/decimal.js';
import { summarizeDividends } from '#lib/dividends.js';

import { transactionQueries } from './db/queries';

export function dividendsForUser(userId: string, today: string) {
	const rows = transactionQueries.dividendsByUserId(userId).map(({ fxRate, ...row }) => ({
		...row,
		cad: dec(row.amount).times(fxRate).toString()
	}));
	return { rows, ...summarizeDividends(rows, today) };
}
