import { ZERO } from '#lib/decimal.js';
import type { Currency } from '#lib/securities.js';

import { getDb } from '../db/index';
import {
	investmentAccountQueries,
	priceQueries,
	securityQueries,
	splitQueries,
	transactionQueries
} from '../db/queries';
import { cashBefore, deriveCash, sharesCashBuys, totalCashCad } from './cash';
import { deriveStoredHoldings, type HoldingSplit } from './derive';
import { valueHoldings } from './valuation';
import { buildValueHistory } from './value-history';

type RealizedRow = { native: string; cad: string };

const appliedSplits = () => splitQueries.applied(getDb());

const splitsUpTo = (splits: HoldingSplit[], date: string) => splits.filter((s) => s.exDate <= date);

const deriveForUser = (userId: string) =>
	deriveStoredHoldings(transactionQueries.forDerivationByUserId(userId), appliedSplits());

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });

export async function valuationForUser(userId: string, today: string) {
	const transactions = transactionQueries.forDerivationByUserId(userId);
	const splits = appliedSplits();
	// A Split with a future ex-date doesn't apply yet: today's close is in today's share terms.
	const { holdings, realized } = deriveStoredHoldings(transactions, splitsUpTo(splits, today));
	const accounts = investmentAccountQueries.listByUserId(userId);
	const accountNames = new Map(accounts.map((a) => [a.id, a.name]));
	const securities = new Map((await securityQueries.list()).map((s) => [s.id, s]));

	const tradingDates = priceQueries.tradingDates();
	const holdingsOn = (date: string | undefined) =>
		date === undefined
			? []
			: deriveStoredHoldings(
					transactions.filter((t) => t.date <= date),
					splitsUpTo(splits, date)
				).holdings;
	const latest = holdingsOn(tradingDates.latest);
	const previous = holdingsOn(tradingDates.previous);

	const held = new Set(
		[...holdings, ...latest, ...previous].filter((h) => h.quantity.gt(0)).map((h) => h.securityId)
	);
	const { holdings: valued, portfolio } = valueHoldings({
		holdings,
		holdingsOn: { latest, previous },
		securities,
		recentCloses: priceQueries.recentCloses([...held]),
		tradingDates,
		marketLatest: priceQueries.latestCloseDateByMarket(),
		usdCad: priceQueries.fxRates('USD'),
		splits,
		today
	});

	const costs = new Map(holdings.map((h) => [`${h.accountId}\u0000${h.securityId}`, h]));
	const rows = valued
		.map((v) => {
			const security = securities.get(v.securityId);
			const holding = costs.get(`${v.accountId}\u0000${v.securityId}`);
			return {
				...v,
				accountName: accountNames.get(v.accountId) ?? '',
				ticker: security?.ticker ?? '',
				market: security?.market ?? '',
				currency: security?.currency ?? 'CAD',
				costNative: holding?.costNative.toString() ?? '0',
				costCad: holding?.costCad.toString() ?? '0',
				averageCostNative: holding?.averageCostNative?.toString() ?? null,
				averageCostCad: holding?.averageCostCad?.toString() ?? null,
				realizedNative: holding?.realizedNative.toString() ?? '0',
				realizedCad: holding?.realizedCad.toString() ?? '0'
			};
		})
		.toSorted((a, b) => byName(a.accountName, b.accountName) || a.ticker.localeCompare(b.ticker));

	const accountValues = accounts
		.filter((a) => rows.some((r) => r.accountId === a.id))
		.map((a) => {
			// `null`, never 0, while none of the Account's Holdings has a CAD value yet.
			const values = rows.flatMap((r) =>
				r.accountId === a.id && r.valueCad !== null ? [r.valueCad] : []
			);
			return {
				id: a.id,
				name: a.name,
				valueCad:
					values.length === 0 ? null : values.reduce((sum, v) => sum.plus(v), ZERO).toString()
			};
		})
		.toSorted((a, b) => byName(a.name, b.name));

	const yearStart = `${today.slice(0, 4)}-01-01`;
	const realizedCadThisYear = transactions
		.filter((t) => t.type === 'sell' && t.date >= yearStart && t.date <= today)
		.reduce((sum, t) => sum.plus(realized.get(t.id)?.cad ?? ZERO), ZERO)
		.toString();

	return { rows, accounts: accountValues, portfolio, realizedCadThisYear };
}

export function valueHistoryForUser(userId: string, today: string) {
	const transactions = transactionQueries.forDerivationByUserId(userId);
	const securityIds = [...new Set(transactions.map((t) => t.securityId))];
	return buildValueHistory({
		transactions,
		currencies: new Map(securityQueries.listByIds(securityIds).map((s) => [s.id, s.currency])),
		closes: priceQueries.closesFor(securityIds),
		usdCad: priceQueries.fxRates('USD'),
		splits: appliedSplits(),
		today
	});
}

export function realizedGainsForUser(userId: string): Map<string, RealizedRow> {
	const { realized } = deriveForUser(userId);
	return new Map(
		[...realized].map(([id, gain]) => [
			id,
			{ native: gain.native.toString(), cad: gain.cad.toString() }
		])
	);
}

const latestUsdCad = () => priceQueries.fxRates('USD').at(-1)?.rate ?? null;

function accountsWithCash(userId: string) {
	const accounts = investmentAccountQueries.listByUserId(userId);
	const byAccount = Map.groupBy(transactionQueries.forCashByUserId(userId), (t) => t.accountId);
	return accounts.map((a) => ({ ...a, cash: deriveCash(a, byAccount.get(a.id) ?? []) }));
}

export function cashCorrectionTargetsForUser(userId: string): Map<string, string> {
	const accounts = new Map(investmentAccountQueries.listByUserId(userId).map((a) => [a.id, a]));
	const transactions = transactionQueries.forCashByUserId(userId);
	const byAccount = Map.groupBy(transactions, (t) => t.accountId);
	const targets = new Map<string, string>();
	for (const t of transactions) {
		const account = accounts.get(t.accountId);
		// One dated before the cash start (moved later since) no longer counts.
		const start = account?.cashStart;
		if (t.type !== 'cash_correction' || !account || !start || t.date < start.date) continue;
		const before = cashBefore(account, byAccount.get(t.accountId) ?? [], t);
		if (before !== null) targets.set(t.id, before.plus(t.amount).toString());
	}
	return targets;
}

export function cashByAccountForUser(userId: string) {
	return accountsWithCash(userId).map((a) => ({ ...a, cash: a.cash?.toString() ?? null }));
}

export function cashTotalForUser(userId: string) {
	const accounts = accountsWithCash(userId);
	const usdCad = accounts.some((a) => a.baseCurrency === 'USD' && a.cash !== null)
		? latestUsdCad()
		: null;
	return totalCashCad(accounts, usdCad);
}

/**
 * Without a valid `chosenId`, picks the only Account with Cash above zero, or none when several
 * have some.
 */
export function couldBuyForUser(userId: string, chosenId: string | null) {
	const accounts = accountsWithCash(userId).filter((a) => a.cashStart !== null);
	const withCash = accounts.filter((a) => a.cash !== null && a.cash.gt(0));
	const chosen =
		accounts.find((a) => a.id === chosenId) ?? (withCash.length === 1 ? withCash[0] : null);
	const usdCad = chosen ? latestUsdCad() : null;
	return {
		couldBuy: {
			accounts: accounts.map((a) => ({ id: a.id, name: a.name })),
			chosen: chosen
				? {
						id: chosen.id,
						baseCurrency: chosen.baseCurrency,
						cash: chosen.cash?.toString() ?? null
					}
				: null
		},
		sharesFor: (close: string | null, currency: Currency) =>
			chosen
				? sharesCashBuys({
						cash: chosen.cash,
						close,
						currency,
						baseCurrency: chosen.baseCurrency,
						usdCad
					})
				: null
	};
}
