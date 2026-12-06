import { type Decimal, ZERO } from '#lib/decimal.js';
import { fxRateOn, latestOnOrBefore, type StoredFxRate } from '#lib/fx.js';
import type { Currency } from '#lib/securities.js';
import { rangeStart, type ValueHistory, type ValuePoint } from '#lib/value-chart.js';

import {
	byDateThenEntry,
	closeInTermsOf,
	deriveStoredHoldings,
	type Holding,
	type HoldingSplit,
	type HoldingTransaction
} from './derive';

// Transactions + stored closes + USD/CAD → the Portfolio value chart's points (decided in #456).
// Pure and recomputed at every load; nothing is stored.
//
// - The points are the dates any charted Security has a stored close (its trading days), up to
//   today. On each, every Holding is as derived from the Transactions dated on or before it.
// - Value: quantity × the latest close on or before the date × USD/CAD on or before it (1 for CAD).
//   Cost: every held Holding's CAD Cost, so it steps only on buys and sells. A Holding with no
//   close (or, if USD, no rate) that old is left out of Value only, so until it has one the gap
//   understates the unrealized gain; the point is marked `partial` and the chart footnotes it. A date when something is held but nothing can be valued has
//   no point (never a 0 Value).
// - Daily points for the last year (every range up to 1Y); weekly points, the last trading day of
//   each Monday-to-Sunday week, from the start (5Y and All).
// - The start is the first Transaction, or the first stored close if later: closes before that
//   can't be had (the provider's free plan serves one year), so earlier history isn't charted.
// - Splits: each date's Holdings are derived with the Splits up to it, and the close valued is put
//   in that date's share terms (divided by the ratio of any Split since), so an ex-date is no
//   cliff. Cost is unchanged by a Split.

type StoredClose = { date: string; close: string };

export type ValueHistoryInput = {
	/** Every Transaction of the user's, in any order. */
	transactions: HoldingTransaction[];
	/** Each Security's native currency. */
	currencies: Map<string, Currency>;
	/** Each Security's stored closes, oldest first. */
	closes: Map<string, StoredClose[]>;
	/** Stored USD/CAD, oldest first. */
	usdCad: StoredFxRate[];
	/** Every applied Split, of any Security. */
	splits: HoldingSplit[];
	/** `YYYY-MM-DD`. */
	today: string;
};

const cents = (amount: Decimal) => Number(amount.round(2).toFixed(2));

/** The Monday of `date`'s week, as `YYYY-MM-DD`. */
function weekOf(date: string): string {
	const day = new Date(`${date}T00:00:00Z`);
	day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
	return day.toISOString().slice(0, 10);
}

/** The last of `points` (oldest first) in each Monday-to-Sunday week. */
export function lastOfEachWeek<T extends { date: string }>(points: T[]): T[] {
	return points.filter((p, i) => {
		const next = points[i + 1];
		return next === undefined || weekOf(next.date) !== weekOf(p.date);
	});
}

/**
 * The chart's daily and weekly points, and whether the Transactions go back further than the
 * stored closes (the All range's footnote).
 */
export function buildValueHistory(input: ValueHistoryInput): ValueHistory {
	const transactions = input.transactions.toSorted(byDateThenEntry);
	const charted = [...new Set(transactions.map((t) => t.securityId))];
	const dates = [
		...new Set(charted.flatMap((id) => (input.closes.get(id) ?? []).map((c) => c.date)))
	].toSorted();

	const firstTransaction = transactions[0]?.date;
	const firstClose = dates[0];
	const start =
		firstTransaction === undefined || firstClose === undefined
			? undefined
			: firstTransaction > firstClose
				? firstTransaction
				: firstClose;

	const points: ValuePoint[] = [];
	let applied = 0;
	let splitsApplied = 0;
	let holdings: Holding[] = [];
	for (const date of dates) {
		if (start === undefined || date < start || date > input.today) continue;
		let upTo = applied;
		while (upTo < transactions.length && (transactions[upTo]?.date ?? '') <= date) upTo += 1;
		const splits = input.splits.filter((s) => s.exDate <= date);
		if (upTo !== applied || splits.length !== splitsApplied) {
			applied = upTo;
			splitsApplied = splits.length;
			holdings = deriveStoredHoldings(transactions.slice(0, applied), splits).holdings;
		}

		let value = ZERO;
		let cost = ZERO;
		let held = 0;
		let valued = 0;
		for (const h of holdings) {
			if (h.quantity.eq(0)) continue;
			held += 1;
			cost = cost.plus(h.costCad);
			const close = latestOnOrBefore(input.closes.get(h.securityId) ?? [], date);
			const rate =
				input.currencies.get(h.securityId) === 'CAD' ? '1' : fxRateOn(input.usdCad, date);
			if (close === undefined || rate === undefined) continue;
			valued += 1;
			const price = closeInTermsOf(
				close,
				date,
				splits.filter((s) => s.securityId === h.securityId)
			);
			value = value.plus(h.quantity.times(price).times(rate));
		}
		// Something held but nothing valued yet: no point, never a 0 (sold out is a true 0).
		if (held > 0 && valued === 0) continue;
		const point: ValuePoint = { date, value: cents(value), cost: cents(cost) };
		if (valued < held) point.partial = true;
		points.push(point);
	}

	const yearAgo = rangeStart('1Y', input.today) ?? '';
	return {
		daily: points.filter((p) => p.date >= yearAgo),
		weekly: lastOfEachWeek(points),
		earlierHistoryNotCharted:
			firstTransaction !== undefined && firstClose !== undefined && firstTransaction < firstClose
	};
}
