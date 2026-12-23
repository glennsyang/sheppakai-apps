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

// A Holding with no close (or, if USD, no rate) that old is left out of Value but not Cost, and the
// point is marked `partial`. The chart starts at the first stored close if that is later than the
// first Transaction. Each close is put in its date's share terms, so an ex-date is no cliff.

type StoredClose = { date: string; close: string };

export type ValueHistoryInput = {
	transactions: HoldingTransaction[];
	currencies: Map<string, Currency>;
	closes: Map<string, StoredClose[]>;
	usdCad: StoredFxRate[];
	splits: HoldingSplit[];
	today: string;
};

const cents = (amount: Decimal) => Number(amount.round(2).toFixed(2));

function weekOf(date: string): string {
	const day = new Date(`${date}T00:00:00Z`);
	day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
	return day.toISOString().slice(0, 10);
}

export function lastOfEachWeek<T extends { date: string }>(points: T[]): T[] {
	return points.filter((p, i) => {
		const next = points[i + 1];
		return next === undefined || weekOf(next.date) !== weekOf(p.date);
	});
}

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
