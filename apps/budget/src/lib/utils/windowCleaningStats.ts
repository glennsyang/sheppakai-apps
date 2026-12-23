type StatsJob = {
	jobDate: string;
	amountCharged: number;
	tip: number;
	durationHours: number | null;
};

export type RecleanDue = {
	intervalDays: number;
	dueDate: string;
	/** Negative when the due date is still ahead. */
	overdueDays: number;
};

type CustomerRates = {
	hourlyRate: number | null;
	tipPct: number | null;
	hoursLogged: number;
};

export function revenue(job: { amountCharged: number; tip: number }): number {
	return job.amountCharged + job.tip;
}

const DAY_MS = 86_400_000;

function toDayNumber(date: string): number {
	return Math.round(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / DAY_MS);
}

function fromDayNumber(day: number): string {
	return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function medianGapDays(jobDates: string[]): number | null {
	const days = [...new Set(jobDates.map(toDayNumber))].toSorted((a, b) => a - b);
	if (days.length < 2) return null;

	const gaps = days.slice(1).map((day, i) => day - days[i]);
	const sorted = gaps.toSorted((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
	return Math.round(median);
}

export function recleanDue(
	jobDates: string[],
	intervalOverride: number | null | undefined,
	today: string
): RecleanDue | null {
	if (jobDates.length === 0) return null;

	const intervalDays = intervalOverride ?? medianGapDays(jobDates);
	if (!intervalDays) return null;

	const lastDay = Math.max(...jobDates.map(toDayNumber));
	const dueDay = lastDay + intervalDays;
	return {
		intervalDays,
		dueDate: fromDayNumber(dueDay),
		overdueDays: toDayNumber(today) - dueDay
	};
}

export function customerRates(jobs: StatsJob[]): CustomerRates {
	let timedEarned = 0;
	let hoursLogged = 0;
	let charged = 0;
	let tips = 0;

	for (const job of jobs) {
		charged += job.amountCharged;
		tips += job.tip;
		if (job.durationHours != null && job.durationHours > 0) {
			hoursLogged += job.durationHours;
			timedEarned += revenue(job);
		}
	}

	return {
		hourlyRate: hoursLogged > 0 ? timedEarned / hoursLogged : null,
		tipPct: charged > 0 ? tips / charged : null,
		hoursLogged
	};
}

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

export function revenueByMonth(
	jobs: StatsJob[],
	year: number
): { month: string; earned: number }[] {
	const totals = Array.from({ length: 12 }, () => 0);
	const prefix = `${year}-`;
	for (const job of jobs) {
		if (!job.jobDate.startsWith(prefix)) continue;
		const monthIndex = Number(job.jobDate.slice(5, 7)) - 1;
		totals[monthIndex] += revenue(job);
	}
	return MONTHS.map((month, i) => ({ month, earned: totals[i] }));
}
