import { type TransactionFilters, transactionQueries } from './db/queries/transactions';
import { cashCorrectionTargetsForUser, realizedGainsForUser } from './holdings/index';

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
