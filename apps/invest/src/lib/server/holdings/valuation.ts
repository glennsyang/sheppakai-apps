import { dec, type Decimal, ZERO } from '#lib/decimal.js';
import { fxRateOn, type StoredFxRate } from '#lib/fx.js';
import type { Currency, Market } from '#lib/securities.js';

import type { Holding } from './derive';

// Holdings + stored closes + USD/CAD → the dashboard's numbers (decided in #452). Pure: the caller
// reads the closes and rates. Results are full-precision decimal strings, `null` where unknown;
// percentages are fractions (`'0.05'` is 5%).
//
// - Value: latest close × the newest stored USD/CAD (1 for CAD).
// - Daily change compares the portfolio's two newest close dates, D and the one before, D′: each
//   Holding's close on or before D × FX on or before D, minus its close on or before D′ × FX on or
//   before D′. On a normal day that is its latest close against the one before; on a US-only
//   holiday a US Holding's close is the same on both dates, so only the currency move shows.
// - Total return: (value + realized gains + net dividends − cost) ÷ cost, not annualized, in native
//   (price only) and CAD (price plus currency effect, ADR 0001).
// - A Holding with no close, or a USD one with no stored USD/CAD, is awaiting price: no value, and
//   left out of the portfolio's figures rather than counted as worth nothing.
//
// Splits (a later ticket) will need the closes compared across an ex-date in the same share terms.

type StoredClose = { date: string; close: string };

export type ValuationInput = {
	/** Every derived Holding, sold-out ones included (their realized gains and dividends count). */
	holdings: Holding[];
	securities: Map<string, { currency: Currency; market: Market }>;
	/** Each Security's newest stored closes, newest first; the two newest are enough. */
	recentCloses: Map<string, StoredClose[]>;
	/** The newest close date of any Security (D), and the newest one before it (D′). */
	tradingDates: { latest: string | undefined; previous: string | undefined };
	/** The newest close date of any Security on each Market: an older latest close is stale. */
	marketLatest: Map<Market, string>;
	/** Stored USD/CAD, oldest first. */
	usdCad: StoredFxRate[];
};

type Return = { amount: string; pct: string | null };

type HoldingValuation = {
	accountId: string;
	securityId: string;
	quantity: string;
	/** `null` while awaiting price. */
	latestClose: { date: string; close: string; stale: boolean } | null;
	valueNative: string | null;
	valueCad: string | null;
	todayNative: string | null;
	todayPctNative: string | null;
	todayCad: string | null;
	todayPctCad: string | null;
	totalReturnNative: Return | null;
	totalReturnCad: Return | null;
};

type PortfolioValuation = {
	valueCad: string;
	/** `null` until two close dates are stored. */
	todayCad: string | null;
	todayPct: string | null;
	costCad: string;
	totalReturnCad: string;
	totalReturnPct: string | null;
	/** Holdings left out of every figure above because they have no price yet. */
	awaitingPrice: number;
};

/** The newest of `closes` (newest first) on or before `date`. */
function closeOn(closes: StoredClose[], date: string | undefined) {
	return date === undefined ? undefined : closes.find((c) => c.date <= date);
}

const ratio = (amount: Decimal, base: Decimal) => (base.gt(0) ? amount.div(base).toString() : null);

function totalReturn(value: Decimal, realized: Decimal, dividends: Decimal, cost: Decimal) {
	return value.plus(realized).plus(dividends).minus(cost);
}

/** Values every Holding with something held, and rolls the portfolio up in CAD. */
export function valueHoldings(input: ValuationInput): {
	holdings: HoldingValuation[];
	portfolio: PortfolioValuation;
} {
	const { latest: day, previous: dayBefore } = input.tradingDates;
	const usdCadOn = (currency: Currency | undefined, date: string | undefined) => {
		if (currency === 'CAD') return dec(1);
		if (date === undefined) return undefined;
		const rate = fxRateOn(input.usdCad, date);
		return rate === undefined ? undefined : dec(rate);
	};
	const latestUsdCad = input.usdCad.at(-1)?.rate;

	let valueCad = ZERO;
	let costCad = ZERO;
	let returnCad = ZERO;
	let todayCad: Decimal | null = null;
	let previousCad = ZERO;
	let awaitingPrice = 0;

	const holdings: HoldingValuation[] = [];
	for (const h of input.holdings) {
		if (h.quantity.eq(0)) {
			// Sold out: nothing to value, but what it earned is part of the portfolio's return.
			returnCad = returnCad.plus(h.realizedCad).plus(h.dividendsCad);
			continue;
		}
		const security = input.securities.get(h.securityId);
		const currency = security?.currency;
		const closes = input.recentCloses.get(h.securityId) ?? [];
		const latest = closes[0];
		const rate =
			currency === 'CAD' ? dec(1) : latestUsdCad === undefined ? undefined : dec(latestUsdCad);

		if (!latest || !rate) {
			awaitingPrice += 1;
			holdings.push({
				accountId: h.accountId,
				securityId: h.securityId,
				quantity: h.quantity.toString(),
				latestClose: null,
				valueNative: null,
				valueCad: null,
				todayNative: null,
				todayPctNative: null,
				todayCad: null,
				todayPctCad: null,
				totalReturnNative: null,
				totalReturnCad: null
			});
			continue;
		}

		const valueNative = h.quantity.times(latest.close);
		const value = valueNative.times(rate);
		const returnNative = totalReturn(
			valueNative,
			h.realizedNative,
			h.dividendsNative,
			h.costNative
		);
		const holdingReturnCad = totalReturn(value, h.realizedCad, h.dividendsCad, h.costCad);

		const now = closeOn(closes, day);
		const before = closeOn(closes, dayBefore);
		const nowRate = usdCadOn(currency, day);
		const beforeRate = usdCadOn(currency, dayBefore);
		const beforeNative = before && h.quantity.times(before.close);
		const todayNative = now && beforeNative && h.quantity.times(now.close).minus(beforeNative);
		const beforeCad = beforeRate && beforeNative?.times(beforeRate);
		const today =
			now && nowRate && beforeCad && h.quantity.times(now.close).times(nowRate).minus(beforeCad);

		valueCad = valueCad.plus(value);
		costCad = costCad.plus(h.costCad);
		returnCad = returnCad.plus(holdingReturnCad);
		if (today && beforeCad) {
			todayCad = (todayCad ?? ZERO).plus(today);
			previousCad = previousCad.plus(beforeCad);
		}

		const stale =
			security !== undefined && latest.date < (input.marketLatest.get(security.market) ?? '');
		holdings.push({
			accountId: h.accountId,
			securityId: h.securityId,
			quantity: h.quantity.toString(),
			latestClose: { ...latest, stale },
			valueNative: valueNative.toString(),
			valueCad: value.toString(),
			todayNative: todayNative?.toString() ?? null,
			todayPctNative: todayNative && beforeNative ? ratio(todayNative, beforeNative) : null,
			todayCad: today?.toString() ?? null,
			todayPctCad: today && beforeCad ? ratio(today, beforeCad) : null,
			totalReturnNative: {
				amount: returnNative.toString(),
				pct: ratio(returnNative, h.costNative)
			},
			totalReturnCad: {
				amount: holdingReturnCad.toString(),
				pct: ratio(holdingReturnCad, h.costCad)
			}
		});
	}

	const today = todayCad;
	return {
		holdings,
		portfolio: {
			valueCad: valueCad.toString(),
			todayCad: today?.toString() ?? null,
			todayPct: today ? ratio(today, previousCad) : null,
			costCad: costCad.toString(),
			totalReturnCad: returnCad.toString(),
			totalReturnPct: ratio(returnCad, costCad),
			awaitingPrice
		}
	};
}
