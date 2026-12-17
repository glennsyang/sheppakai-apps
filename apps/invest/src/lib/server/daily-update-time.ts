// When the hourly Daily update trigger runs it (glossary **Daily update time**), reading the saved
// hour and the run history; the gating itself is the pure `dailyUpdateDue`.

import { APP_TIME_ZONE } from '$app/env/public';
import type { CronPlan } from '@sheppakai/shared/cron';

import { dailyUpdateCron, dailyUpdateDue, sameDayIn } from '#lib/daily-update-time.js';

import { dailyUpdateHour } from './app-settings';
import { dailyUpdateRunQueries } from './db/queries';

/** Whether a Daily update has started today (`APP_TIME_ZONE`), forced or scheduled. */
export function dailyUpdateRanToday(now = new Date()): boolean {
	return sameDayIn(APP_TIME_ZONE, now, dailyUpdateRunQueries.lastStartedAt());
}

/**
 * What a trigger at `now` does: a no-op (`{ skipped }`, no check-in), or a run that checks in
 * with the saved hour as the Sentry monitor's schedule in `APP_TIME_ZONE`.
 */
export function planDailyUpdate({
	force,
	now = new Date()
}: {
	force: boolean;
	now?: Date;
}): CronPlan {
	const hour = dailyUpdateHour();
	const due = dailyUpdateDue({
		now,
		hour,
		timeZone: APP_TIME_ZONE,
		lastStartedAt: dailyUpdateRunQueries.lastStartedAt(),
		force
	});
	if (!due.due) return { skip: true, result: { skipped: due.reason } };
	return { skip: false, schedule: dailyUpdateCron(hour), timezone: APP_TIME_ZONE };
}
