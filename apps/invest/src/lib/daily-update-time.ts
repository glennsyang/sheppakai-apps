export const DEFAULT_DAILY_UPDATE_HOUR = 20;

/** Two hours after the US close, so today's closes have been posted. */
export const EARLIEST_DAILY_UPDATE_HOUR = 18;

/** Any later and the run could leave the day whose closes it fetches. */
export const LATEST_DAILY_UPDATE_HOUR = 23;

export const DAILY_UPDATE_HOURS = Array.from(
	{ length: LATEST_DAILY_UPDATE_HOUR - EARLIEST_DAILY_UPDATE_HOUR + 1 },
	(_, i) => EARLIEST_DAILY_UPDATE_HOUR + i
);

function dayAndHour(moment: Date, timeZone: string): { day: string; hour: number } {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(moment);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((p) => p.type === type)?.value ?? '';
	return { day: `${part('year')}-${part('month')}-${part('day')}`, hour: Number(part('hour')) };
}

export function sameDayIn(timeZone: string, now: Date, moment: Date | undefined): boolean {
	return moment !== undefined && dayAndHour(moment, timeZone).day === dayAndHour(now, timeZone).day;
}

type DailyUpdateDue =
	| { due: true }
	| { due: false; reason: 'notYet' }
	/**
	 * `fillsSlot`: a forced run already covered today, so this trigger only checks in; otherwise
	 * Sentry would report a miss.
	 */
	| { due: false; reason: 'alreadyRan'; fillsSlot: boolean };

/**
 * One run per day: the first trigger at or after `hour`. A forced trigger always runs and counts as
 * that day's run.
 */
export function dailyUpdateDue(options: {
	now: Date;
	hour: number;
	timeZone: string;
	lastStartedAt: Date | undefined;
	force: boolean;
}): DailyUpdateDue {
	const { now, hour, timeZone, lastStartedAt, force } = options;
	if (force) return { due: true };
	const current = dayAndHour(now, timeZone);
	if (lastStartedAt !== undefined) {
		const last = dayAndHour(lastStartedAt, timeZone);
		if (last.day === current.day) {
			const fillsSlot = current.hour === hour && last.hour < hour;
			return { due: false, reason: 'alreadyRan', fillsSlot };
		}
	}
	if (current.hour < hour) return { due: false, reason: 'notYet' };
	return { due: true };
}

export const dailyUpdateCron = (hour: number): string => `0 ${hour} * * *`;

export function formatHour(hour: number): string {
	const suffix = hour < 12 ? 'am' : 'pm';
	return `${hour % 12 === 0 ? 12 : hour % 12} ${suffix}`;
}
