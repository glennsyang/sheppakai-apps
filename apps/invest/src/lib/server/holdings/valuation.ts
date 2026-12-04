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
// - Total return: (value + realized gains + net dividends − cost) ÷ what every buy cost (shares
//   since sold included, so selling a winner doesn't inflate it), not annualized, in native (price
//   only) and CAD (price plus currency effect, ADR 0001).
// - A Holding with no close is awaiting price: no figures, and left out of the portfolio's rather
//   than counted as worth nothing. A USD one with a close but no stored USD/CAD keeps its native
//   figures and is left out of the CAD ones.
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
	/** `null` while awaiting price; the CAD figures are also `null` while awaiting USD/CAD. */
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
	/** `null` while no held Holding has a CAD value. */
	valueCad: string | null;
	/** `null` until two close dates are stored. */
	todayCad: string | null;
	todayPct: string | null;
	/** What every buy cost in CAD, shares since sold included: the Total return base. */
	investedCad: string;
	/** `null` while nothing has a cost to measure it against, or nothing held has a CAD value. */
	totalReturnCad: string | null;
	totalReturnPct: string | null;
	/** Held Holdings left out of every figure above: no close yet (or an unknown Security)… */
	awaitingPrice: number;
	/** …or a USD close but no stored USD/CAD (their native figures still show). */
	awaitingUsdCad: number;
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
	const usdCadOn = (currency: Currency, date: string | undefined) => {
		if (currency === 'CAD') return dec(1);
		if (date === undefined) return undefined;
		const rate = fxRateOn(input.usdCad, date);
		return rate === undefined ? undefined : dec(rate);
	};
	const latestUsdCad = usdCadOn('USD', input.usdCad.at(-1)?.date);

	let valueCad = ZERO;
	let investedCad = ZERO;
	let returnCad = ZERO;
	let todayCad: Decimal | null = null;
	let previousCad = ZERO;
	let awaitingPrice = 0;
	let awaitingUsdCad = 0;
	let valued = 0;

	const holdings: HoldingValuation[] = [];
	for (const h of input.holdings) {
		if (h.quantity.eq(0)) {
			// Sold out: nothing to value, but what it cost and earned is part of the portfolio's return.
			returnCad = returnCad.plus(h.realizedCad).plus(h.dividendsCad);
			investedCad = investedCad.plus(h.boughtCad);
			continue;
		}
		const row: HoldingValuation = {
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
		};
		holdings.push(row);

		const security = input.securities.get(h.securityId);
		const closes = input.recentCloses.get(h.securityId) ?? [];
		const latest = closes[0];
		if (!security || !latest) {
			awaitingPrice += 1;
			continue;
		}

		// Native figures need only the closes.
		const valueNative = h.quantity.times(latest.close);
		const returnNative = totalReturn(
			valueNative,
			h.realizedNative,
			h.dividendsNative,
			h.costNative
		);
		const now = closeOn(closes, day);
		const before = closeOn(closes, dayBefore);
		const nowNative = now && h.quantity.times(now.close);
		const beforeNative = before && h.quantity.times(before.close);
		const todayNative = nowNative && beforeNative && nowNative.minus(beforeNative);

		row.latestClose = {
			...latest,
			stale: latest.date < (input.marketLatest.get(security.market) ?? '')
		};
		row.valueNative = valueNative.toString();
		row.todayNative = todayNative?.toString() ?? null;
		row.todayPctNative = todayNative && beforeNative ? ratio(todayNative, beforeNative) : null;
		row.totalReturnNative = {
			amount: returnNative.toString(),
			pct: ratio(returnNative, h.boughtNative)
		};

		// CAD figures also need USD/CAD for a USD Security.
		const rate = security.currency === 'CAD' ? dec(1) : latestUsdCad;
		if (!rate) {
			awaitingUsdCad += 1;
			continue;
		}
		const value = valueNative.times(rate);
		const holdingReturnCad = totalReturn(value, h.realizedCad, h.dividendsCad, h.costCad);
		const nowRate = usdCadOn(security.currency, day);
		const beforeRate = usdCadOn(security.currency, dayBefore);
		const beforeCad = beforeRate && beforeNative?.times(beforeRate);
		const today = nowRate && beforeCad && nowNative?.times(nowRate).minus(beforeCad);

		valued += 1;
		valueCad = valueCad.plus(value);
		investedCad = investedCad.plus(h.boughtCad);
		returnCad = returnCad.plus(holdingReturnCad);
		if (today && beforeCad) {
			todayCad = (todayCad ?? ZERO).plus(today);
			previousCad = previousCad.plus(beforeCad);
		}

		row.valueCad = value.toString();
		row.todayCad = today?.toString() ?? null;
		row.todayPctCad = today && beforeCad ? ratio(today, beforeCad) : null;
		row.totalReturnCad = {
			amount: holdingReturnCad.toString(),
			pct: ratio(holdingReturnCad, h.boughtCad)
		};
	}

	// Sold-out gains alone would read as the whole portfolio's return while what is held has no value.
	const awaiting = awaitingPrice + awaitingUsdCad;
	const hasReturn = investedCad.gt(0) && (valued > 0 || awaiting === 0);
	return {
		holdings,
		portfolio: {
			// `null`, never 0, while no held Holding has a CAD value.
			valueCad: valued > 0 ? valueCad.toString() : null,
			todayCad: todayCad?.toString() ?? null,
			todayPct: todayCad ? ratio(todayCad, previousCad) : null,
			investedCad: investedCad.toString(),
			totalReturnCad: hasReturn ? returnCad.toString() : null,
			totalReturnPct: hasReturn ? ratio(returnCad, investedCad) : null,
			awaitingPrice,
			awaitingUsdCad
		}
	};
}
