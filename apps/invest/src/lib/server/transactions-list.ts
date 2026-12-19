import { type TransactionFilters, transactionQueries } from './db/queries/transactions';
import { cashCorrectionTargetsForUser, realizedGainsForUser } from './holdings/index';

/**
 * The user's Transactions matching `filters`, newest first, each with the figures worked out from
 * all of their Transactions: a sell's realized gain, and the Cash a Cash correction set (it stores
 * only the difference). Both are `null` on every other row.
 */
export async function transactionsForUser(userId: string, filters: TransactionFilters = {}) {
	const realized = realizedGainsForUser(userId);
	const cashTo = cashCorrectionTargetsForUser(userId);
	return (await transactionQueries.listByUserId(userId, filters)).map((row) => ({
		...row,
		realizedNative: realized.get(row.id)?.native ?? null,
		realizedCad: realized.get(row.id)?.cad ?? null,
		cashTo: cashTo.get(row.id) ?? null
	}));
}
