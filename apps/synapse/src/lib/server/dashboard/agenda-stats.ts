import { addDaysToDateString, getStartOfWeek, getWeekDates } from '#lib/utils/date.js';

export type DashboardDateRanges = {
	today: string;
	startOfThisWeekDate: string;
	endOfThisWeekDate: string;
	startOfLastWeekDate: string;
	startOfMonthDate: string;
	thisWeekDates: string[];
	lastWeekDates: string[];
	meditationRangeStart: Date;
	meditationRangeEnd: Date;
	agenda8WeeksStart: string;
	workout4WeeksStart: string;
	upcomingEndDate: string;
	tasksCompletionRangeStart: Date;
	tasksCompletionRangeEnd: Date;
	dueSoonEndDate: string;
};

export function buildDateRanges(today: string): DashboardDateRanges {
	const startOfThisWeekDate = getStartOfWeek(today);
	const endOfThisWeekDate = addDaysToDateString(startOfThisWeekDate, 7);
	const startOfLastWeekDate = addDaysToDateString(startOfThisWeekDate, -7);
	return {
		today,
		startOfThisWeekDate,
		endOfThisWeekDate,
		startOfLastWeekDate,
		startOfMonthDate: addDaysToDateString(today, -30),
		thisWeekDates: getWeekDates(startOfThisWeekDate),
		lastWeekDates: getWeekDates(startOfLastWeekDate),
		meditationRangeStart: new Date(`${addDaysToDateString(startOfLastWeekDate, -1)}T00:00:00.000Z`),
		meditationRangeEnd: new Date(`${addDaysToDateString(endOfThisWeekDate, 1)}T00:00:00.000Z`),
		agenda8WeeksStart: addDaysToDateString(startOfThisWeekDate, -49),
		workout4WeeksStart: addDaysToDateString(today, -28),
		upcomingEndDate: addDaysToDateString(today, 90),
		tasksCompletionRangeStart: new Date(
			`${addDaysToDateString(startOfLastWeekDate, -1)}T00:00:00.000Z`
		),
		tasksCompletionRangeEnd: new Date(`${addDaysToDateString(endOfThisWeekDate, 1)}T00:00:00.000Z`),
		dueSoonEndDate: addDaysToDateString(today, 7)
	};
}

/** See GLOSSARY.md: Keep-Up Verdict. */
export type KeepUpVerdict = 'off-track' | 'slipping' | 'on-track' | 'too-new';

export type KeepUpItem = {
	/** The Standing Item's group id. */
	key: string;
	title: string;
	done: number;
	scheduled: number;
	verdict: KeepUpVerdict;
};

type KeepUpEntry = {
	date: string;
	completed: boolean;
	title: string;
	templateGroupId: string | null;
};

const KEEP_UP_DAYS = 28;
const MIN_SCHEDULED_DAYS = 4;
const VERDICT_ORDER: KeepUpVerdict[] = ['off-track', 'slipping', 'on-track', 'too-new'];

function toVerdict(done: number, scheduled: number): KeepUpVerdict {
	if (scheduled < MIN_SCHEDULED_DAYS) return 'too-new';
	const rate = done / scheduled;
	if (rate >= 0.7) return 'on-track';
	if (rate >= 0.4) return 'slipping';
	return 'off-track';
}

function rateOf(item: KeepUpItem): number {
	return item.scheduled > 0 ? item.done / item.scheduled : 0;
}

/**
 * The Keep-Up Rate and Verdict of each Standing Item that hasn't ended, over the 28 days ending
 * yesterday. Today counts only once it's ticked off. Worst verdict first, then the lowest rate.
 */
export function buildKeepUpItems(
	entries: KeepUpEntry[],
	activeStandingItemIds: Set<string>,
	today: string
): KeepUpItem[] {
	const windowStart = addDaysToDateString(today, -KEEP_UP_DAYS);
	const tallies = new Map<
		string,
		{ title: string; titleDate: string; done: number; scheduled: number }
	>();

	for (const entry of entries) {
		const key = entry.templateGroupId;
		if (!key || !activeStandingItemIds.has(key)) continue;
		if (entry.date < windowStart || entry.date > today) continue;
		if (entry.date === today && !entry.completed) continue;

		let tally = tallies.get(key);
		if (!tally) {
			tally = { title: entry.title, titleDate: entry.date, done: 0, scheduled: 0 };
			tallies.set(key, tally);
		}
		if (entry.date > tally.titleDate) {
			tally.title = entry.title;
			tally.titleDate = entry.date;
		}
		tally.scheduled++;
		if (entry.completed) tally.done++;
	}

	return Array.from(tallies, ([key, { title, done, scheduled }]) => ({
		key,
		title,
		done,
		scheduled,
		verdict: toVerdict(done, scheduled)
	})).sort(
		(a, b) =>
			VERDICT_ORDER.indexOf(a.verdict) - VERDICT_ORDER.indexOf(b.verdict) || rateOf(a) - rateOf(b)
	);
}
