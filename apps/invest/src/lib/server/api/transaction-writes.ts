import type { z } from 'zod';

import { dec, FX_RATE_DP } from '#lib/decimal.js';
import {
	createCashTransactionSchema,
	createDividendSchema,
	createTransactionSchema
} from '#lib/formSchemas/index.js';
import { fxRateOn } from '#lib/fx.js';

import { maxTrackedSecurities } from '../app-settings';
import { getDb } from '../db/index';
import { priceQueries, securityQueries, transactionQueries } from '../db/queries';
import { refuseTypeChange, type TransactionInput, writeTransaction } from '../transactions';
import { refuse, type SavedResult } from '../write-result';
import {
	apiTransaction,
	type apiCreateTransaction,
	type apiUpdateTransaction
} from './schemas/writes';
import { invalid, validated } from './validate';

// Turns an API body into what the Transaction forms post, then writes it through
// `writeTransaction`. Nothing here awaits, so what is read can't change before the write.

type ApiTransaction = z.output<typeof apiTransaction>;

/** Checks `body` with the form schema of its type. A missing FX rate passes as 1. */
function toInput(body: ApiTransaction): TransactionInput {
	const withRate = { fxRate: '1', ...body };
	if (body.type === 'buy' || body.type === 'sell') {
		return validated(createTransactionSchema, withRate);
	}
	if (body.type === 'dividend') {
		return { ...validated(createDividendSchema, withRate), type: 'dividend' };
	}
	return validated(createCashTransactionSchema, body);
}

const currencyOf = (securityId: string) => securityQueries.findById(getDb(), securityId)?.currency;

/**
 * Records a Transaction. A USD one sent without an FX rate takes the stored USD/CAD for its date,
 * or the latest one before it (ADR 0001).
 */
export function createTransactionFromApi(
	userId: string,
	{ transaction, allowDuplicate }: z.output<typeof apiCreateTransaction>
): SavedResult {
	let values = toInput(transaction);
	if (
		'securityId' in values &&
		'securityId' in transaction &&
		transaction.fxRate === undefined &&
		currencyOf(values.securityId) === 'USD'
	) {
		const rate = fxRateOn(priceQueries.fxRates('USD'), values.date);
		if (rate === undefined) {
			return refuse(
				409,
				`There's no stored USD/CAD rate on or before ${values.date}. Send fxRate.`,
				'no_fx_rate'
			);
		}
		values = { ...values, fxRate: dec(rate).round(FX_RATE_DP).toString() };
	}
	return writeTransaction(
		userId,
		{ kind: 'create', values },
		{ maxTracked: maxTrackedSecurities(), refuseDuplicate: !allowDuplicate }
	);
}

/**
 * Changes only the fields sent. The FX rate stays as stored when the date changes (ADR 0001), but
 * a move from a CAD to a USD Security needs a new one.
 */
export function updateTransactionFromApi(
	userId: string,
	id: string,
	body: z.output<typeof apiUpdateTransaction>
): SavedResult {
	const existing = transactionQueries.findForUser(getDb(), userId, id);
	if (!existing) return refuse(404, 'That transaction no longer exists.');
	const refused = body.type && refuseTypeChange(existing.type, body.type);
	if (refused) return refused;

	const { type, date, accountId, amount } = existing;
	const common = { type, date, accountId, note: existing.note };
	let values: TransactionInput;
	if (existing.securityId === null) {
		values = toInput(validated(apiTransaction, { ...common, amount: amountOf(existing), ...body }));
		if (type === 'cash_correction' && body.amount === undefined) {
			// Only the difference is stored, so a move would silently set some other Cash.
			if (values.date !== date || values.accountId !== accountId) {
				throw invalid('Send amount, the Cash to set, when moving a cash correction');
			}
			values = { type, date, accountId, note: values.note, amount: undefined };
		}
	} else {
		const { securityId, quantity, price, commission, withholdingTax, fxRate } = existing;
		const own = type === 'dividend' ? { amount, withholdingTax } : { quantity, price, commission };
		const moved = body.securityId !== undefined && body.securityId !== securityId;
		if (
			moved &&
			body.fxRate === undefined &&
			currencyOf(securityId) === 'CAD' &&
			currencyOf(body.securityId ?? '') === 'USD'
		) {
			throw invalid('Send fxRate when moving a transaction to a USD security');
		}
		values = toInput(validated(apiTransaction, { ...common, securityId, fxRate, ...own, ...body }));
	}
	return writeTransaction(
		userId,
		{ kind: 'update', id, values },
		{ maxTracked: maxTrackedSecurities() }
	);
}

/** A stored Cash transaction's amount as its form takes it: a correction's difference can be negative. */
const amountOf = ({ type, amount }: { type: string; amount: string }) =>
	type === 'cash_correction' ? '0' : amount;
