// The dashboard's Portfolio value chart (decided in #456) and the Security page's price chart:
// their ranges and which points each shows.
// The points themselves are built on the server (`#lib/server/holdings/value-history.ts`).

export const CHART_RANGES = ['1M', '3M', '6M', 'YTD', '1Y', '5Y', 'All'] as const;
export type ChartRange = (typeof CHART_RANGES)[number];

/** A chart point; amounts are CAD rounded to cents, for display only. */
export type ValuePoint = {
	date: string;
	value: number;
	cost: number;
	/** Set when a held Holding had no close (or USD/CAD) that old: Value leaves it out, Cost doesn't. */
	partial?: true;
};

/** What the dashboard's load sends: every range is a slice of one of these. */
export type ValueHistory = {
	/** The last year, one point per trading day. */
	daily: ValuePoint[];
	/** Everything charted, one point per week (its last trading day). */
	weekly: ValuePoint[];
	/** The Transactions go back further than the stored closes: All says so in a footnote. */
	earlierHistoryNotCharted: boolean;
};

const MONTHS_BACK: Partial<Record<ChartRange, number>> = {
	'1M': 1,
	'3M': 3,
	'6M': 6,
	'1Y': 12,
	'5Y': 60
};

/** `YYYY-MM-DD` that many calendar months before `date`, clamped to the end of a shorter month. */
function monthsBefore(date: string, months: number): string {
	const [year, month, day] = date.split('-').map(Number) as [number, number, number];
	const index = year * 12 + (month - 1) - months;
	const y = Math.floor(index / 12);
	const m = (index % 12) + 1;
	const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${y}-${pad(m)}-${pad(Math.min(day, lastDay))}`;
}

/** The first date `range` shows as of `today` (`YYYY-MM-DD`); `undefined` for All. */
export function rangeStart(range: ChartRange, today: string): string | undefined {
	if (range === 'All') return undefined;
	if (range === 'YTD') return `${today.slice(0, 4)}-01-01`;
	return monthsBefore(today, MONTHS_BACK[range] ?? 0);
}

/** Whether `range` shows weekly points (5Y and All) rather than daily ones. */
export const isWeeklyRange = (range: ChartRange) => range === '5Y' || range === 'All';

/** A Security page price chart point: a close in today's share terms, for display only. */
type PricePoint = { date: string; close: number };

/** What the Security page's load sends: daily points for the last year, weekly for everything. */
export type PriceHistory = { daily: PricePoint[]; weekly: PricePoint[] };

/** The points `range` shows: daily up to 1Y, weekly for 5Y and All. */
export function pointsForRange<T extends { date: string }>(
	history: { daily: T[]; weekly: T[] },
	range: ChartRange,
	today: string
): T[] {
	const points = isWeeklyRange(range) ? history.weekly : history.daily;
	const start = rangeStart(range, today);
	return start === undefined ? points : points.filter((p) => p.date >= start);
}
