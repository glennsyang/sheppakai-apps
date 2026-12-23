export const CHART_RANGES = ['1M', '3M', '6M', 'YTD', '1Y', '5Y', 'All'] as const;
export type ChartRange = (typeof CHART_RANGES)[number];

export type ValuePoint = {
	date: string;
	value: number;
	cost: number;
	/** Some held Holding had no close (or USD/CAD) that old: Value leaves it out, Cost doesn't. */
	partial?: true;
};

export type ValueHistory = {
	daily: ValuePoint[];
	weekly: ValuePoint[];
	earlierHistoryNotCharted: boolean;
};

const MONTHS_BACK: Partial<Record<ChartRange, number>> = {
	'1M': 1,
	'3M': 3,
	'6M': 6,
	'1Y': 12,
	'5Y': 60
};

/** Clamped to the end of a shorter month. */
function monthsBefore(date: string, months: number): string {
	const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
	const index = year * 12 + (month - 1) - months;
	const y = Math.floor(index / 12);
	const m = (index % 12) + 1;
	const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${y}-${pad(m)}-${pad(Math.min(day, lastDay))}`;
}

export function rangeStart(range: ChartRange, today: string): string | undefined {
	if (range === 'All') return undefined;
	if (range === 'YTD') return `${today.slice(0, 4)}-01-01`;
	return monthsBefore(today, MONTHS_BACK[range] ?? 0);
}

export const isWeeklyRange = (range: ChartRange) => range === '5Y' || range === 'All';

export function pointsForRange<T extends { date: string }>(
	history: { daily: T[]; weekly: T[] },
	range: ChartRange,
	today: string
): T[] {
	const points = isWeeklyRange(range) ? history.weekly : history.daily;
	const start = rangeStart(range, today);
	return start === undefined ? points : points.filter((p) => p.date >= start);
}
