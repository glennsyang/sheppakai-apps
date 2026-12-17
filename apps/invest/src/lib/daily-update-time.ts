// The glossary **Daily update time**: a whole hour in `APP_TIME_ZONE` (an App setting). The
// workflow triggers the Daily update every hour; `dailyUpdateDue` says which trigger runs it. Pure,
// and the time zone is a parameter, so it works on the client too and tests can pick the zone.

/** 8 pm: the Daily update time while none is saved (03:00 UTC in America/Vancouver, fixed UTC-7). */
export const DEFAULT_DAILY_UPDATE_HOUR = 20;

/** 6 pm: no earlier, so today's closes have been posted (two hours after the US close). */
export const EARLIEST_DAILY_UPDATE_HOUR = 18;

/** 11 pm: the latest, so the run stays on the day whose closes it fetches. */
export const LATEST_DAILY_UPDATE_HOUR = 23;

/** The hours an admin can pick, earliest first. */
export const DAILY_UPDATE_HOURS = Array.from(
	{ length: LATEST_DAILY_UPDATE_HOUR - EARLIEST_DAILY_UPDATE_HOUR + 1 },
	(_, i) => EARLIEST_DAILY_UPDATE_HOUR + i
);

/** The day (`YYYY-MM-DD`) and hour (0–23) of a moment in `timeZone`, from the runtime's tz data. */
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

/** Whether `moment` falls on the same `timeZone` day as `now`. */
export function sameDayIn(timeZone: string, now: Date, moment: Date | undefined): boolean {
	return moment !== undefined && dayAndHour(moment, timeZone).day === dayAndHour(now, timeZone).day;
}

type DailyUpdateDue =
	| { due: true }
	| { due: false; reason: 'notYet' }
	/**
	 * `fillsSlot`: today's run started before the saved hour (a forced run) and this is the trigger
	 * in that hour, so it checks in for the scheduled slot; otherwise Sentry would report a miss.
	 */
	| { due: false; reason: 'alreadyRan'; fillsSlot: boolean };

/**
 * Whether a trigger at `now` runs the Daily update: one run per `timeZone` day, the first trigger
 * at or after the saved `hour`. A forced trigger (a manual workflow run) always runs, and then
 * counts as that day's run.
 */
export function dailyUpdateDue(options: {
	now: Date;
	hour: number;
	timeZone: string;
	/** When the last run started (its day's claim); `undefined` before the first. */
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

/** The Sentry monitor's crontab for a saved hour (paired with `timezone: APP_TIME_ZONE`). */
export const dailyUpdateCron = (hour: number): string => `0 ${hour} * * *`;

/** An hour as people say it, e.g. `8 pm`. */
export function formatHour(hour: number): string {
	const suffix = hour < 12 ? 'am' : 'pm';
	return `${hour % 12 === 0 ? 12 : hour % 12} ${suffix}`;
}
