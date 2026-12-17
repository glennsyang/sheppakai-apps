// When the hourly Daily update trigger runs it (glossary **Daily update time**). The gating is
// the pure `dailyUpdateDue`; here it meets the saved hour and the claimed days. A run claims its
// APP_TIME_ZONE day before calling any provider, so a run that fails or is cut short by a restart
// still counts as that day's run (no retry; the next day's run catches up).

import { APP_TIME_ZONE } from '$app/env/public';
import type { CronPlan } from '@sheppakai/shared/cron';

import { dailyUpdateCron, dailyUpdateDue, sameDayIn } from '#lib/daily-update-time.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import { dailyUpdateHour } from './app-settings';
import { dailyUpdateDayQueries } from './db/queries';

/** Claimed days older than this are pruned on each claim. */
const KEEP_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// A run in progress in this process. The workflow's concurrency group already queues triggers one
// at a time; this also stops a forced run starting on top of one still going.
let running = false;

/** Whether a Daily update has started today (`APP_TIME_ZONE`), forced or scheduled. */
export function dailyUpdateRanToday(now = new Date()): boolean {
	return sameDayIn(APP_TIME_ZONE, now, dailyUpdateDayQueries.lastStartedAt());
}

/**
 * What a trigger at `now` does: a no-op (`{ skipped }`, no check-in, or one `ok` check-in when it
 * fills the slot of a run forced earlier that day), or a run that has claimed today and checks in
 * with the saved hour as the Sentry monitor's schedule in `APP_TIME_ZONE`. A run it plans must be
 * started with `runClaimedDailyUpdate`, which releases the in-progress guard.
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

/** Runs a Daily update `planDailyUpdate` planned, then lets the next one start. */
export async function runClaimedDailyUpdate<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} finally {
		running = false;
	}
}
