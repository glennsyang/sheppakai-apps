import { CRON_SECRET } from '$app/env/private';
import { createCronHandler } from '@sheppakai/shared/cron';

import { runDailyUpdate } from '#lib/server/daily-update.js';
import { logger } from '#lib/server/logger.js';
import { getMarketData } from '#lib/server/market-data/index.js';
import { alertNotifier } from '#lib/server/notifications/index.js';

import type { RequestHandler } from './$types';

// The Daily update, POSTed by `.github/workflows/invest-daily-update.yml` (03:00 UTC). It owns the
// Sentry account's one cron monitor (docs/SENTRY.md). A run cut short by the provider still answers
// 200 with its summary; the workflow's jq-check fails on `stoppedBy`, so that shows up as a failed
// workflow, and an authFailed is reported to Sentry from the run itself.
export const POST: RequestHandler = createCronHandler({
	secret: CRON_SECRET,
	name: 'daily update',
	run: () => runDailyUpdate({ marketData: getMarketData(), notifier: alertNotifier() }),
	monitor: {
		slug: 'invest-daily-update',
		// Must match the `cron:` line in .github/workflows/invest-daily-update.yml.
		schedule: '0 3 * * *',
		checkinMargin: 30,
		// One provider call at a time, each timing out at 15 s, for at most ~20 calls.
		maxRuntime: 10
	},
	logger
});
