import type { AccountValues, CashStart } from '#lib/accounts.js';
import { dec } from '#lib/decimal.js';

import { investmentAccountQueries, transactionQueries } from './db/queries';
import { refuse, type SavedResult } from './write-result';

// Editing and deleting one of the user's Accounts, and setting its cash start (ADR 0003).

const notFound = () => refuse(404, 'That account no longer exists.');

/**
 * Changes the given values of the Account and keeps the rest, unless its base currency would change under
 * amounts stored in the old one.
 */
export async function updateAccount(
	userId: string,
	id: string,
	changes: Partial<AccountValues>
): Promise<SavedResult> {
	const existing = investmentAccountQueries.listByUserId(userId).find((a) => a.id === id);
	if (!existing) return notFound();
	const { name, type, baseCurrency } = { ...existing, ...changes };
	// The cash start's opening amount and every Cash transaction are in the current base currency:
	// a new one would silently reinterpret them.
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

/** Deletes the Account, unless it has Transactions: Holdings are derived from them. */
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

/** Sets or moves the Account's cash start, or clears it with `null` so the Account shows no Cash. */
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
