import { CRON_SECRET } from '$app/env/private';
import { createCronHandler } from '@sheppakai/shared/cron';

import { DEFAULT_DAILY_UPDATE_HOUR, dailyUpdateCron } from '#lib/daily-update-time.js';
import { planDailyUpdate, runClaimedDailyUpdate } from '#lib/server/daily-update-time.js';
import { runDailyUpdate } from '#lib/server/daily-update.js';
import { logger } from '#lib/server/logger.js';
import { getMarketData } from '#lib/server/market-data/index.js';
import { alertNotifier } from '#lib/server/notifications/index.js';

import type { RequestHandler } from './$types';

async function isForced(request: Request): Promise<boolean> {
	try {
		const body: unknown = await request.json();
		return typeof body === 'object' && body !== null && 'force' in body && body.force === true;
	} catch {
		return false;
	}
}

// A trigger that isn't due is a 200 no-op. A run cut short by the provider also answers 200; the
// workflow's jq-check fails on `stoppedBy`.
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
		// Unused: every run's plan gives the saved hour's schedule.
		schedule: dailyUpdateCron(DEFAULT_DAILY_UPDATE_HOUR),
		checkinMargin: 30,
		// One provider call at a time, each timing out at 15 s, for at most ~20 calls.
		maxRuntime: 10
	},
	logger
});
