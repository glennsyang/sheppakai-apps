// A run claims its day before calling any provider, so one that fails still counts as that day's
// run (no retry; the next day's catches up).

import { APP_TIME_ZONE } from '$app/env/public';
import type { CronPlan } from '@sheppakai/shared/cron';

import { dailyUpdateCron, dailyUpdateDue, sameDayIn } from '#lib/daily-update-time.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import { dailyUpdateHour } from './app-settings';
import { dailyUpdateDayQueries } from './db/queries';

const KEEP_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// The workflow already queues triggers; this also stops a forced run starting on top of one still
// going.
let running = false;

export function dailyUpdateRanToday(now = new Date()): boolean {
	return sameDayIn(APP_TIME_ZONE, now, dailyUpdateDayQueries.lastStartedAt());
}

/**
 * A planned run must be started with `runClaimedDailyUpdate`, which releases the in-progress guard.
 */
export function planDailyUpdate({
	force,
	now = new Date()
}: {
	force: boolean;
	now?: Date;
}): CronPlan {
	if (running) return { skip: true, result: { skipped: 'running' } };
	const hour = dailyUpdateHour();
	const schedule = { schedule: dailyUpdateCron(hour), timezone: APP_TIME_ZONE };
	const due = dailyUpdateDue({
		now,
		hour,
		timeZone: APP_TIME_ZONE,
		lastStartedAt: dailyUpdateDayQueries.lastStartedAt(),
		force
	});
	if (!due.due) {
		const checkIn = due.reason === 'alreadyRan' && due.fillsSlot ? schedule : undefined;
		return { skip: true, result: { skipped: due.reason }, checkIn };
	}
	// A forced run goes ahead on a day already claimed; the first claim stands.
	if (!dailyUpdateDayQueries.claim(todayInAppTimeZone(now), now) && !force) {
		return { skip: true, result: { skipped: 'alreadyRan' } };
	}
	dailyUpdateDayQueries.pruneBefore(new Date(now.getTime() - KEEP_DAYS_MS));
	running = true;
	return { skip: false, ...schedule };
}

export async function runClaimedDailyUpdate<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} finally {
		running = false;
	}
}
