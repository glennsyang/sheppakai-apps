import { AMOUNT_DP, dec, FX_RATE_DP, parseDecimal, PRICE_DP, QUANTITY_DP } from '#lib/decimal.js';
import {
	type CashTransactionType,
	isCashTransactionType,
	type TradeType,
	TRANSACTION_TYPE_LABELS,
	type TransactionType,
	type TransactionValues
} from '#lib/transactions.js';
import { formatLocalTimestamp } from '#lib/utils/dates.js';

import { getDb } from './db/index';
import { investmentAccountQueries, securityQueries, splitQueries } from './db/queries';
import { type SyncDb, transactionQueries } from './db/queries/transactions';
import { cashBefore } from './holdings/cash';
import { type BelowZero, deriveHoldings, type HoldingTransaction } from './holdings/derive';
import { checkTrackedCap, heldSecurityIds } from './tracked-cap';
import { trackedApartFromHoldings } from './tracked-securities';
import { type Refusal, refuse, type SavedResult } from './write-result';

// Creating, editing and deleting a Transaction. Each write that touches a Buy, Sell or Dividend
// works out the Holdings before and after its change and is refused, with a reason, when the
// change would take a Holding below zero at any point in date order, leave a Dividend with no Buy
// on or before its date in its Account, or start tracking one Security too many. A Cash
// transaction (Deposit, Withdrawal, Cash correction) never touches Holdings, and Cash is never
// checked (ADR 0003): below zero is shown, not refused.

type InputBase = Pick<TransactionValues, 'date' | 'accountId' | 'fxRate'> & {
	securityId: string;
	note: string;
};

/**
 * A Transaction as its form posts it: decimal strings not yet canonical, blanks allowed. A Cash
 * transaction's `amount` is a Deposit's or Withdrawal's size, or the Cash a Cash correction sets;
 * left out when editing a Cash correction, it keeps the difference already stored.
 */
export type TransactionInput =
	| (InputBase & { type: TradeType; quantity: string; price: string; commission: string })
	| (InputBase & { type: 'dividend'; amount: string; withholdingTax: string })
	| {
			type: CashTransactionType;
			date: string;
			accountId: string;
			amount?: string | undefined;
			note: string;
	  };

export type TransactionChange =
	| { kind: 'create'; values: TransactionInput }
	| { kind: 'update'; id: string; values: TransactionInput }
	| { kind: 'delete'; id: string };

// Stands in for the id of a Transaction not yet inserted, while its change is checked. A real id
// is a UUID, so this can never collide.
const NEW_ID = '\u0000new';

function canonical(input: string, dp: number) {
	const parsed = parseDecimal(input === '' ? '0' : input, dp);
	if (parsed === null) throw new Error(`Unvalidated decimal reached the write: "${input}"`);
	return parsed;
}

export function belowZeroText(db: SyncDb, userId: string, { transaction, held }: BelowZero) {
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

type CashInput = Extract<TransactionInput, { type: CashTransactionType }>;

const isCashInput = (input: TransactionInput): input is CashInput =>
	isCashTransactionType(input.type);

/** Which form edits a type: a Buy and a Sell share one; every other type has its own. */
const formOf = (type: TransactionType) => (type === 'buy' || type === 'sell' ? 'trade' : type);

/**
 * Refuses an edit that changes a Transaction's kind: a Dividend can't become a Buy or Sell, nor
 * the reverse, and a Cash transaction stays the type it was entered as.
 */
export function refuseTypeChange(from: TransactionType, to: TransactionType): Refusal | undefined {
	return formOf(from) === formOf(to)
		? undefined
		: refuse(409, changeOfKindText(from, to), 'type_change');
}

/** Why an edit can't change a Transaction's kind: `buy or sell` for the Buy/Sell form. */
function changeOfKindText(from: TransactionType, to: TransactionType) {
	const kinds = new Set([formOf(from), formOf(to)]);
	if (kinds.has('trade') && kinds.has('dividend')) {
		return "A dividend can't become a buy or sell, or the reverse. Delete it and add a new one.";
	}
	const name = (type: TransactionType) =>
		formOf(type) === 'trade' ? 'buy or sell' : TRANSACTION_TYPE_LABELS[type].toLowerCase();
	return `A ${name(from)} can't become a ${name(to)}. Delete it and add a new one.`;
}

/**
 * A Cash transaction's values: a Deposit's or Withdrawal's amount as posted, or for a Cash
 * correction the difference between the Cash it sets and the Cash just before it (`at`, its place
 * in date order; `existing` is left out of the count). A `Refusal` when there's no Cash to
 * correct then.
 */
function resolveCashValues(
	db: SyncDb,
	userId: string,
	input: CashInput,
	at: { entryOrder: number; existing: { id: string; amount: string } | undefined }
): TransactionValues | Refusal {
	const account = investmentAccountQueries.findCashAccountForUser(db, userId, input.accountId);
	if (!account) return refuse(404, 'That account no longer exists.');

	const values = {
		type: input.type,
		date: input.date,
		accountId: input.accountId,
		securityId: null,
		quantity: '0',
		price: '0',
		commission: '0',
		amount: input.amount === undefined ? '0' : canonical(input.amount, AMOUNT_DP),
		withholdingTax: '0',
		// In the Account's base currency, so never converted.
		fxRate: '1',
		note: input.note === '' ? null : input.note
	};
	if (input.amount === undefined) {
		if (input.type !== 'cash_correction' || !at.existing) {
			throw new Error('Only an edited Cash correction can leave out its amount');
		}
		return { ...values, amount: at.existing.amount };
	}
	if (input.type !== 'cash_correction') return values;

	if (!account.cashStart) {
		return refuse(
			409,
			'Set a cash start on this account first: there is no Cash to set yet.',
			'no_cash_start'
		);
	}
	if (input.date < account.cashStart.date) {
		return refuse(
			409,
			`Date it on or after the cash start, ${formatLocalTimestamp(account.cashStart.date)}: ` +
				`Cash isn't counted before then.`,
			'before_cash_start'
		);
	}
	const others = transactionQueries
		.forCashInAccount(db, userId, account.id)
		.filter((t) => t.id !== at.existing?.id);
	const before = cashBefore(account, others, { date: input.date, entryOrder: at.entryOrder });
	if (before === null) {
		return refuse(
			409,
			"This account's Cash can't be counted (a CAD transaction in a USD account), so it can't be set.",
			'cash_not_countable'
		);
	}
	// Full precision, never exponent notation, so Cash right after it is exactly the amount typed.
	return { ...values, amount: dec(values.amount).minus(before).toFixed() };
}

/** Checks the posted Account and Security and makes the values canonical; a `Refusal` if not. */
function resolveValues(
	db: SyncDb,
	userId: string,
	input: Exclude<TransactionInput, CashInput>
): TransactionValues | Refusal {
	if (investmentAccountQueries.findNameForUser(db, userId, input.accountId) === undefined)
		return refuse(404, 'That account no longer exists.');

	const picked = securityQueries.findById(db, input.securityId);
	if (!picked) return refuse(404, 'That security no longer exists.');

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

/**
 * Whether the user already has a Transaction with the same Account, Security, type, date, and
 * quantity and price or amount. Cash corrections never count: setting Cash to the same amount
 * twice is harmless.
 */
function isDuplicate(db: SyncDb, userId: string, values: TransactionValues): boolean {
	return (
		values.type !== 'cash_correction' &&
		transactionQueries
			.sameDay(db, userId, values)
			.some(
				(t) =>
					t.quantity === values.quantity && t.price === values.price && t.amount === values.amount
			)
	);
}

/**
 * Applies `change` for the user if it keeps every Holding at or above zero and under the cap.
 * `refuseDuplicate` also refuses creating one identical to a stored Transaction, for callers that
 * may send the same one twice.
 */
export function writeTransaction(
	userId: string,
	change: TransactionChange,
	{ maxTracked, refuseDuplicate = false }: { maxTracked: number; refuseDuplicate?: boolean }
): SavedResult {
	return getDb().transaction((db) => {
		const existing =
			change.kind === 'create' ? undefined : transactionQueries.findForUser(db, userId, change.id);
		if (change.kind !== 'create' && !existing) {
			return refuse(404, 'That transaction no longer exists.');
		}

		// A new Transaction goes after every other on its date.
		const entryOrder = existing?.entryOrder ?? Number.MAX_SAFE_INTEGER;
		let values: TransactionValues | undefined;
		if (change.kind !== 'delete') {
			const changed = existing && refuseTypeChange(existing.type, change.values.type);
			if (changed) return changed;
			const input = change.values;
			const resolved = isCashInput(input)
				? resolveCashValues(db, userId, input, { entryOrder, existing })
				: resolveValues(db, userId, input);
			if ('ok' in resolved) return resolved;
			values = resolved;
			if (change.kind === 'create' && refuseDuplicate && isDuplicate(db, userId, values)) {
				return refuse(409, 'An identical transaction is already recorded.', 'duplicate');
			}
		}

		const replaced = asHoldingTransaction(existing);
		const replacement =
			values && asHoldingTransaction({ ...values, id: existing?.id ?? NEW_ID, entryOrder });

		// A change to a Cash transaction alone can't move a Holding or the cap.
		if (replaced || replacement) {
			const refused = checkHoldings(
				db,
				userId,
				replaced ? [replaced] : [],
				replacement ? [replacement] : [],
				maxTracked
			);
			if (refused) return refused;
		}

		if (change.kind === 'create' && values) {
			return { ok: true, id: transactionQueries.insert(db, userId, values) };
		}
		if (change.kind === 'update' && values) {
			transactionQueries.update(db, userId, change.id, values);
			return { ok: true, id: change.id };
		}
		if (change.kind !== 'delete') throw new Error('A Transaction write had no values');
		transactionQueries.delete(db, userId, change.id);
		return { ok: true, id: change.id };
	});
}

/** A stored or new row as Holdings derivation sees it; `undefined` for a Cash transaction. */
function asHoldingTransaction(
	row:
		| (Omit<TransactionValues, 'note' | 'withholdingTax'> & { id: string; entryOrder: number })
		| undefined
): HoldingTransaction | undefined {
	if (!row || row.securityId === null || isCashTransactionType(row.type)) return undefined;
	const { type, securityId } = row;
	return {
		id: row.id,
		accountId: row.accountId,
		securityId,
		type,
		date: row.date,
		entryOrder: row.entryOrder,
		quantity: row.quantity,
		price: row.price,
		commission: row.commission,
		amount: row.amount,
		fxRate: row.fxRate
	};
}

/**
 * Refuses replacing the `replaced` Transactions with the `replacements` (either
 * may be empty) when that takes a Holding below zero, leaves a Dividend with no prior Buy, or
 * breaks the Tracked securities cap; `undefined` when it's allowed.
 */
export function checkHoldings(
	db: SyncDb,
	userId: string,
	replaced: HoldingTransaction[],
	replacements: HoldingTransaction[],
	maxTracked: number
): Refusal | undefined {
	// Every user's Transactions: the cap counts Securities held anywhere.
	const before = transactionQueries.allForDerivation(db);
	const replacedIds = new Set(replaced.map((t) => t.id));
	const after = [...before.filter((t) => !replacedIds.has(t.id)), ...replacements];

	// Only the Holdings this change touches can newly go below zero.
	const touched = [...replaced, ...replacements];
	const affected = after.filter((t) =>
		touched.some((p) => p.accountId === t.accountId && p.securityId === t.securityId)
	);
	const splits = splitQueries.applied(db);
	const derived = deriveHoldings(affected, splits);
	if ('belowZero' in derived) {
		return refuse(409, belowZeroText(db, userId, derived.belowZero), 'below_zero');
	}
	if ('noPriorBuy' in derived) {
		return refuse(409, noPriorBuyText(db, userId, derived.noPriorBuy), 'no_prior_buy');
	}

	// Securities with an armed Alert or on the Watchlist stay tracked whatever this change does
	// to Holdings.
	const others = trackedApartFromHoldings(db);
	const cap = checkTrackedCap({
		before: new Set([...heldSecurityIds(before, splits), ...others]),
		after: new Set([...heldSecurityIds(after, splits), ...others]),
		max: maxTracked
	});
	if (!cap.ok) return refuse(409, cap.reason, 'tracked_cap');
	return undefined;
}
