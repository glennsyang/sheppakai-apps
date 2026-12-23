import type { AccountValues, CashStart } from '#lib/accounts.js';
import { dec } from '#lib/decimal.js';

import { investmentAccountQueries, transactionQueries } from './db/queries';
import { refuse, type SavedResult } from './write-result';

const notFound = () => refuse(404, 'That account no longer exists.');

export async function updateAccount(
	userId: string,
	id: string,
	changes: Partial<AccountValues>
): Promise<SavedResult> {
	const existing = investmentAccountQueries.listByUserId(userId).find((a) => a.id === id);
	if (!existing) return notFound();
	const { name, type, baseCurrency } = { ...existing, ...changes };
	// The opening amount and every Cash transaction are in the current base currency: a new one would
	// silently reinterpret them.
	switch (await investmentAccountQueries.update(userId, id, { name, type, baseCurrency })) {
		case 'notFound':
			return notFound();
		case 'cashStartSet':
			return refuse(
				409,
				'This account has a cash start in its current currency. Clear the cash start first, then change the base currency.',
				'cash_start_set'
			);
		case 'cashTransactions':
			return refuse(
				409,
				'This account has cash transactions (deposits, withdrawals or cash corrections) in its current currency. Delete them first, then change the base currency.',
				'has_cash_transactions'
			);
		case 'updated':
			return { ok: true, id };
	}
}

export async function deleteAccount(userId: string, id: string): Promise<SavedResult> {
	if (await transactionQueries.existsForAccount(userId, id)) {
		return refuse(
			409,
			'This account has transactions. Delete them first, then delete the account.',
			'has_transactions'
		);
	}
	return (await investmentAccountQueries.delete(userId, id)) ? { ok: true, id } : notFound();
}

export async function setCashStart(
	userId: string,
	id: string,
	cashStart: CashStart | null
): Promise<SavedResult> {
	const saved = await investmentAccountQueries.setCashStart(
		userId,
		id,
		cashStart && { ...cashStart, amount: dec(cashStart.amount).toString() }
	);
	return saved ? { ok: true, id } : notFound();
}
