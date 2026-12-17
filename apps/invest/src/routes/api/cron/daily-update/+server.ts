import { CRON_SECRET } from '$app/env/private';
import { createCronHandler } from '@sheppakai/shared/cron';

import { DEFAULT_DAILY_UPDATE_HOUR, dailyUpdateCron } from '#lib/daily-update-time.js';
import { planDailyUpdate, runClaimedDailyUpdate } from '#lib/server/daily-update-time.js';
import { runDailyUpdate } from '#lib/server/daily-update.js';
import { logger } from '#lib/server/logger.js';
import { getMarketData } from '#lib/server/market-data/index.js';
import { alertNotifier } from '#lib/server/notifications/index.js';

import type { RequestHandler } from './$types';

/** Whether the body is `{ "force": true }` (a manual workflow run); anything else isn't forced. */
async function isForced(request: Request): Promise<boolean> {
	try {
		const body: unknown = await request.json();
		return typeof body === 'object' && body !== null && 'force' in body && body.force === true;
	} catch {
		return false;
	}
}

// The Daily update, POSTed every hour by `.github/workflows/invest-daily-update.yml`. A trigger runs
// it only at or after the Daily update time (an App setting, in APP_TIME_ZONE) on a day with no run
// yet, or when forced; any other trigger is a 200 no-op (`result.skipped`) with no check-in. It
// owns the Sentry account's one cron monitor (docs/SENTRY.md), whose schedule each check-in builds
// from the saved hour. A run cut short by the provider still answers 200 with its summary; the
// workflow's jq-check fails on `stoppedBy`, so that shows up as a failed workflow, and an
// authFailed is reported to Sentry from the run itself.
export const POST: RequestHandler = createCronHandler({
	secret: CRON_SECRET,
	name: 'daily update',
	plan: async (request) => planDailyUpdate({ force: await isForced(request) }),
	run: () =>
		runClaimedDailyUpdate(() =>
			runDailyUpdate({ marketData: getMarketData(), notifier: alertNotifier() })
		),
	monitor: {
		slug: 'invest-daily-update',
		// Unused: every run's plan gives the saved hour's schedule, in APP_TIME_ZONE.
		schedule: dailyUpdateCron(DEFAULT_DAILY_UPDATE_HOUR),
		checkinMargin: 30,
		// One provider call at a time, each timing out at 15 s, for at most ~20 calls.
		maxRuntime: 10
	},
	logger
});
