/**
 * All times are in the app time zone (`APP_TIME_ZONE`). `runNotificationJob` logs each send to
 * prevent duplicates.
 */

import { APP_TIME_ZONE } from '$app/env/public';

import { logger } from '#lib/server/logger.js';

import { getDb } from '../db';
import { morningDigestJob } from '../digest/process-morning-digests';
import { createJobClock } from '../notification-jobs/clock';
import type { Notifier } from '../notification-jobs/notifier';
import { productionNotifier } from '../notification-jobs/production-notifier';
import { runNotificationJob, type Db } from '../notification-jobs/run-job';
import { tasksDueTodayDigestJob } from './digests';
import { loggingReminderJob, planningReminderJob } from './family-worship-reminders';
import { meditationReminderJob } from './meditation-reminders';
import { scheduledVisitReminderJob, visitTodayReminderJob } from './visit-reminders';
import { visitWarningJob } from './visit-warnings';
import { workoutReminderJob } from './workout-reminders';

type RunOptions = { now?: Date; db?: Db; notifier?: Notifier };

export async function runEmailNotifications({
	now = new Date(),
	db = getDb(),
	notifier = productionNotifier
}: RunOptions = {}): Promise<{ ok: true } | { ok: false; error: Error }> {
	const clock = createJobClock(now);
	const ctx = { db, clock };

	logger.debug('🚀 Starting email notifications job run...', {
		utc: now.toISOString(),
		timeZone: APP_TIME_ZONE,
		appTime: `${clock.today} ${clock.hour}:${clock.minute}`,
		weekday: clock.weekday
	});

	try {
		await runNotificationJob(morningDigestJob, ctx, notifier);
		await runNotificationJob(tasksDueTodayDigestJob, ctx, notifier);
		await runNotificationJob(workoutReminderJob, ctx, notifier);
		await runNotificationJob(meditationReminderJob, ctx, notifier);
		await runNotificationJob(visitWarningJob, ctx, notifier);
		await runNotificationJob(visitTodayReminderJob, ctx, notifier);
		await runNotificationJob(scheduledVisitReminderJob, ctx, notifier);
		await runNotificationJob(planningReminderJob, ctx, notifier);
		await runNotificationJob(loggingReminderJob, ctx, notifier);

		logger.debug('\n✅ Email notifications cron job completed successfully!');
		return { ok: true };
	} catch (error) {
		logger.error('\n❌ Email notifications cron job failed:', error);
		return { ok: false, error: error instanceof Error ? error : new Error('Unknown error') };
	}
}
