import { type Decimal, PRICE_DP, ZERO } from '#lib/decimal.js';
import { rangeStart } from '#lib/value-chart.js';

type AdjustedClose = { date: string; adjusted: Decimal };
type DatedClose = { close: string; date: string };
/** A fraction, and the date of the close it is measured from. */
type ChangeSince = { change: string; since: string };

export type PriceStats = {
	/** Where the stored closes start: a 52-week range over less than 52 weeks says so. */
	firstCloseDate: string;
	low52Week: DatedClose;
	high52Week: DatedClose;
	/** `null` with fewer closes stored than the average takes in. */
	average50Day: string | null;
	average200Day: string | null;
	/** `null` when the stored closes start over a week later. */
	change3Month: ChangeSince | null;
	change1Year: ChangeSince | null;
};

export const FRACTION_DP = 4;

/** A one-year Backfill can start a few days late, as a year ago may be a weekend or holiday. */
const LATE_START_DAYS = 7;

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** `amount ÷ base − 1`, or `null` when there is no base. */
export function changeFrom(base: Decimal, amount: Decimal): string | null {
	return base.eq(0) ? null : amount.div(base).minus(1).round(FRACTION_DP).toString();
}

const price = (value: Decimal) => value.round(PRICE_DP).toString();
const dated = (c: AdjustedClose): DatedClose => ({ close: price(c.adjusted), date: c.date });

/**
 * A Security's price context as of `today`, from its closes up to then (oldest first, all in the
 * same share terms); `null` with none in the last 52 weeks.
 */
export function priceStats(closes: AdjustedClose[], today: string): PriceStats | null {
	const yearStart = rangeStart('1Y', today) ?? '';
	const year = closes.filter((c) => c.date >= yearStart);
	const first = closes[0];
	const latest = year.at(-1);
	if (!first || !latest) return null;

	const average = (days: number) =>
		closes.length < days
			? null
			: price(
					closes
						.slice(-days)
						.reduce((sum, c) => sum.plus(c.adjusted), ZERO)
						.div(days)
				);
	const changeSince = (start: string): ChangeSince | null => {
		const base =
			closes.findLast((c) => c.date <= start) ??
			(daysBetween(start, first.date) <= LATE_START_DAYS ? first : undefined);
		const change = base ? changeFrom(base.adjusted, latest.adjusted) : null;
		return base && change !== null ? { change, since: base.date } : null;
	};

	return {
		firstCloseDate: first.date,
		low52Week: dated(year.reduce((low, c) => (c.adjusted.lt(low.adjusted) ? c : low))),
		high52Week: dated(year.reduce((high, c) => (c.adjusted.gt(high.adjusted) ? c : high))),
		average50Day: average(50),
		average200Day: average(200),
		change3Month: changeSince(rangeStart('3M', today) ?? ''),
		change1Year: changeSince(yearStart)
	};
}
