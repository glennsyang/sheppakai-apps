import { dec, type Decimal, ZERO } from '#lib/decimal.js';
import { fxRateOn, type StoredFxRate } from '#lib/fx.js';
import type { Currency, Market } from '#lib/securities.js';

import { closeInTermsOf, type Holding, type HoldingSplit } from './derive';

// Holdings + stored closes + USD/CAD → the dashboard's numbers (decided in #452). Pure: the caller
// reads the closes and rates. Results are full-precision decimal strings, `null` where unknown;
// percentages are fractions (`'0.05'` is 5%).
//
// - Value: latest close × the newest stored USD/CAD (1 for CAD).
// - Daily change compares the portfolio's two newest close dates, D and the one before, D′. Each
//   position is valued as it stood after each date's Transactions: quantity × its close on or
//   before that date × FX on or before it. The change is the difference in (value − cost +
//   realized gains) between the two, so shares bought in between count from their price, and
//   shares sold count to theirs. With no Transactions in between, that is the quantity × the move
//   in close × FX; on a US-only holiday a US close is the same on both dates, so only the currency
//   move shows. Its percentage is on the value at D′ plus what was bought in between.
// - Total return: (value + realized gains + net dividends − cost) ÷ what every buy cost (shares
//   since sold included, so selling a winner doesn't inflate it), not annualized, in native (price
//   only) and CAD (price plus currency effect, ADR 0001).
// - A Holding with no close is awaiting price: no figures, and left out of the portfolio's rather
//   than counted as worth nothing. A USD one with a close but no stored USD/CAD keeps its native
//   figures and is left out of the CAD ones.
// - Splits: closes stay raw. Each position is derived with the Splits up to its date, and a close is
//   put in that date's share terms (divided by the ratio of any Split between them), so the earlier
//   close of two straddling an ex-date is divided by the ratio. Value is in today's share terms.

type StoredClose = { date: string; close: string };

export type ValuationInput = {
	/** Every derived Holding, sold-out ones included (their realized gains and dividends count). */
	holdings: Holding[];
	/** The Holdings derived from Transactions dated on or before D, and on or before D′. */
	holdingsOn: { latest: Holding[]; previous: Holding[] };
	securities: Map<string, { currency: Currency; market: Market }>;
	/** Each Security's newest stored closes, newest first; the two newest are enough. */
	recentCloses: Map<string, StoredClose[]>;
	/** The newest close date of any Security (D), and the newest one before it (D′). */
	tradingDates: { latest: string | undefined; previous: string | undefined };
	/** The newest close date of any Security on each Market: an older latest close is stale. */
	marketLatest: Map<Market, string>;
	/** Stored USD/CAD, oldest first. */
	usdCad: StoredFxRate[];
	/** Every applied Split, of any Security. */
	splits: HoldingSplit[];
	/** `YYYY-MM-DD`: `holdings` are derived with the Splits up to this date. */
	today: string;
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

const keyOf = (h: { accountId: string; securityId: string }) =>
	`${h.accountId}\u0000${h.securityId}`;

/** A Holding's figures in one currency: native, or CAD at each Transaction's own rate. */
const inNative = (h: Holding) => ({
	cost: h.costNative,
	realized: h.realizedNative,
	bought: h.boughtNative
});
const inCad = (h: Holding) => ({ cost: h.costCad, realized: h.realizedCad, bought: h.boughtCad });

/** What a position stood at after one date's Transactions: its value, and its gain before dividends. */
function standing(
	h: Holding | undefined,
	figures: (h: Holding) => { cost: Decimal; realized: Decimal; bought: Decimal },
	close: Decimal | undefined,
	rate: Decimal | undefined
) {
	if (!h) return { value: ZERO, gain: ZERO, bought: ZERO };
	const { cost, realized, bought } = figures(h);
	if (h.quantity.eq(0)) return { value: ZERO, gain: realized.minus(cost), bought };
	if (!close || !rate) return undefined;
	const value = h.quantity.times(close).times(rate);
	return { value, gain: value.minus(cost).plus(realized), bought };
}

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

	const splitsOf = (securityId: string) => input.splits.filter((s) => s.securityId === securityId);
	/** The close on or before `date`, in `date`'s share terms. */
	const priceOn = (securityId: string, closes: StoredClose[], date: string) => {
		const close = closeOn(closes, date);
		return close && closeInTermsOf(close, date, splitsOf(securityId));
	};

	const latestOn = new Map(input.holdingsOn.latest.map((h) => [keyOf(h), h]));
	const previousOn = new Map(input.holdingsOn.previous.map((h) => [keyOf(h), h]));

	/** One position's daily change, native or CAD; `null` when a close or rate it needs is missing. */
	const dailyChange = (key: string, securityId: string, cad: boolean) => {
		const security = input.securities.get(securityId);
		if (!security || day === undefined || dayBefore === undefined) return null;
		const closes = input.recentCloses.get(securityId) ?? [];
		const figures = cad ? inCad : inNative;
		const rateOn = (date: string) => (cad ? usdCadOn(security.currency, date) : dec(1));
		const now = standing(latestOn.get(key), figures, priceOn(securityId, closes, day), rateOn(day));
		const before = standing(
			previousOn.get(key),
			figures,
			priceOn(securityId, closes, dayBefore),
			rateOn(dayBefore)
		);
		if (!now || !before) return null;
		return {
			amount: now.gain.minus(before.gain),
			base: before.value.plus(now.bought.minus(before.bought))
		};
	};

	let valueCad = ZERO;
	let investedCad = ZERO;
	let returnCad = ZERO;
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

		// Native figures need only the closes, put in today's share terms.
		const price = closeInTermsOf(latest, input.today, splitsOf(h.securityId));
		const valueNative = h.quantity.times(price);
		const returnNative = totalReturn(
			valueNative,
			h.realizedNative,
			h.dividendsNative,
			h.costNative
		);
		const todayNative = dailyChange(keyOf(h), h.securityId, false);

		row.latestClose = {
			date: latest.date,
			close: price.toString(),
			stale: latest.date < (input.marketLatest.get(security.market) ?? '')
		};
		row.valueNative = valueNative.toString();
		row.todayNative = todayNative?.amount.toString() ?? null;
		row.todayPctNative = todayNative ? ratio(todayNative.amount, todayNative.base) : null;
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
		const today = dailyChange(keyOf(h), h.securityId, true);

		valued += 1;
		valueCad = valueCad.plus(value);
		investedCad = investedCad.plus(h.boughtCad);
		returnCad = returnCad.plus(holdingReturnCad);

		row.valueCad = value.toString();
		row.todayCad = today?.amount.toString() ?? null;
		row.todayPctCad = today ? ratio(today.amount, today.base) : null;
		row.totalReturnCad = {
			amount: holdingReturnCad.toString(),
			pct: ratio(holdingReturnCad, h.boughtCad)
		};
	}

	// The portfolio's daily change takes in every position held at either date, so one sold on D
	// (no row now) still counts.
	let todayCad: Decimal | null = null;
	let todayBase = ZERO;
	const positions = new Map(
		[...input.holdingsOn.previous, ...input.holdingsOn.latest].map((h) => [keyOf(h), h.securityId])
	);
	for (const [key, securityId] of positions) {
		const change = dailyChange(key, securityId, true);
		if (!change) continue;
		todayCad = (todayCad ?? ZERO).plus(change.amount);
		todayBase = todayBase.plus(change.base);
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
			todayPct: todayCad ? ratio(todayCad, todayBase) : null,
			investedCad: investedCad.toString(),
			totalReturnCad: hasReturn ? returnCad.toString() : null,
			totalReturnPct: hasReturn ? ratio(returnCad, investedCad) : null,
			awaitingPrice,
			awaitingUsdCad
		}
	};
}
