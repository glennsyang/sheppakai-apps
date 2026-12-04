import { AMOUNT_DP, FX_RATE_DP, parseDecimal, PRICE_DP, QUANTITY_DP } from '#lib/decimal.js';
import type { TradeType, TransactionValues } from '#lib/transactions.js';
import { formatLocalTimestamp } from '#lib/utils/dates.js';

import { getDb } from './db/index';
import { investmentAccountQueries, securityQueries } from './db/queries';
import { type SyncDb, transactionQueries } from './db/queries/transactions';
import {
	type BelowZero,
	deriveHoldings,
	deriveStoredHoldings,
	type HoldingTransaction
} from './holdings/derive';
import { checkTrackedCap } from './tracked-securities';

// Creating, editing and deleting a Transaction. Each write works out the Holdings before and
// after its change and is refused, with a reason, when the change would take a Holding below zero
// at any point in date order, leave a Dividend with no Buy on or before its date in its Account,
// or start tracking one Security too many.

type InputBase = Pick<TransactionValues, 'date' | 'accountId' | 'securityId' | 'fxRate'> & {
	note: string;
};

/** A Transaction as its form posts it: decimal strings not yet canonical, blanks allowed. */
type TransactionInput =
	| (InputBase & { type: TradeType; quantity: string; price: string; commission: string })
	| (InputBase & { type: 'dividend'; amount: string; withholdingTax: string });

export type TransactionChange =
	| { kind: 'create'; values: TransactionInput }
	| { kind: 'update'; id: string; values: TransactionInput }
	| { kind: 'delete'; id: string };

export type WriteResult = { ok: true } | { ok: false; status: 404 | 409; text: string };

// Stands in for the id of a Transaction not yet inserted, while its change is checked. A real id
// is a UUID, so this can never collide.
const NEW_ID = '\u0000new';

function canonical(input: string, dp: number) {
	const parsed = parseDecimal(input === '' ? '0' : input, dp);
	if (parsed === null) throw new Error(`Unvalidated decimal reached the write: "${input}"`);
	return parsed;
}

const refuse = (status: 404 | 409, text: string): WriteResult => ({ ok: false, status, text });

/** Securities held (above zero) in any Account. Stored Transactions never go below zero. */
function heldSecurityIds(transactions: HoldingTransaction[]) {
	const result = deriveStoredHoldings(transactions);
	return new Set(result.holdings.filter((h) => h.quantity.gt(0)).map((h) => h.securityId));
}

function belowZeroText(db: SyncDb, userId: string, { transaction, held }: BelowZero) {
	const accountName = investmentAccountQueries.findNameForUser(db, userId, transaction.accountId);
	const ticker = securityQueries.findById(db, transaction.securityId)?.ticker;
	return (
		`That would take your ${ticker ?? 'security'} holding in ` +
		`${accountName ?? 'that account'} below zero: the sell of ${transaction.quantity} on ` +
		`${formatLocalTimestamp(transaction.date)} is more than the ${held.toString()} held then.`
	);
}

function noPriorBuyText(db: SyncDb, userId: string, dividend: HoldingTransaction) {
	const accountName = investmentAccountQueries.findNameForUser(db, userId, dividend.accountId);
	const ticker = securityQueries.findById(db, dividend.securityId)?.ticker;
	return (
		`There's no buy of ${ticker ?? 'that security'} in ${accountName ?? 'that account'} on or ` +
		`before ${formatLocalTimestamp(dividend.date)}, the date of its dividend. A dividend needs ` +
		`a buy in the same account first.`
	);
}

/** Checks the posted Account and Security and makes the values canonical; `WriteResult` if not. */
function resolveValues(
	db: SyncDb,
	userId: string,
	input: TransactionInput
): TransactionValues | WriteResult {
	if (investmentAccountQueries.findNameForUser(db, userId, input.accountId) === undefined)
		return refuse(404, 'That account no longer exists. Refresh the page.');

	const picked = securityQueries.findById(db, input.securityId);
	if (!picked) return refuse(404, 'That security no longer exists. Refresh the page.');

	const common = {
		type: input.type,
		date: input.date,
		accountId: input.accountId,
		securityId: input.securityId,
		// A CAD Security's rate to CAD is always 1, whatever was posted.
		fxRate: picked.currency === 'CAD' ? '1' : canonical(input.fxRate, FX_RATE_DP),
		note: input.note === '' ? null : input.note
	};
	if (input.type === 'dividend') {
		return {
			...common,
			quantity: '0',
			price: '0',
			commission: '0',
			amount: canonical(input.amount, AMOUNT_DP),
			withholdingTax: canonical(input.withholdingTax, AMOUNT_DP)
		};
	}
	return {
		...common,
		quantity: canonical(input.quantity, QUANTITY_DP),
		price: canonical(input.price, PRICE_DP),
		commission: canonical(input.commission, PRICE_DP),
		amount: '0',
		withholdingTax: '0'
	};
}

/** Applies `change` for the user if it keeps every Holding at or above zero and under the cap. */
export function writeTransaction(
	userId: string,
	change: TransactionChange,
	{ maxTracked }: { maxTracked: number }
): WriteResult {
	return getDb().transaction((db) => {
		const existing =
			change.kind === 'create' ? undefined : transactionQueries.findForUser(db, userId, change.id);
		if (change.kind !== 'create' && !existing) {
			return refuse(404, 'That transaction no longer exists. Refresh the page.');
		}

		let values: TransactionValues | undefined;
		if (change.kind !== 'delete') {
			// Each form edits its own kind: a Dividend can't become a Buy or Sell, nor the reverse.
			if (existing && (existing.type === 'dividend') !== (change.values.type === 'dividend')) {
				return refuse(
					409,
					"A dividend can't become a buy or sell, or the reverse. Delete it and add a new one."
				);
			}
			const resolved = resolveValues(db, userId, change.values);
			if ('ok' in resolved) return resolved;
			values = resolved;
		}

		// Every user's Transactions: the cap counts Securities held anywhere.
		const before = transactionQueries.allForDerivation(db);
		const after = before.filter((t) => t.id !== existing?.id);
		if (values) {
			after.push({
				...values,
				id: existing?.id ?? NEW_ID,
				entryOrder: existing?.entryOrder ?? Number.MAX_SAFE_INTEGER
			});
		}

		// Only the Holdings this change touches can newly go below zero.
		const touched = [existing, values].filter((t) => t !== undefined);
		const affected = after.filter((t) =>
			touched.some((p) => p.accountId === t.accountId && p.securityId === t.securityId)
		);
		const derived = deriveHoldings(affected);
		if ('belowZero' in derived) return refuse(409, belowZeroText(db, userId, derived.belowZero));
		if ('noPriorBuy' in derived) {
			return refuse(409, noPriorBuyText(db, userId, derived.noPriorBuy));
		}

		const cap = checkTrackedCap({
			before: heldSecurityIds(before),
			after: heldSecurityIds(after),
			max: maxTracked
		});
		if (!cap.ok) return refuse(409, cap.reason);

		if (change.kind === 'create' && values) transactionQueries.insert(db, userId, values);
		else if (change.kind === 'update' && values) {
			transactionQueries.update(db, userId, change.id, values);
		} else if (change.kind === 'delete') transactionQueries.delete(db, userId, change.id);
		return { ok: true };
	});
}
