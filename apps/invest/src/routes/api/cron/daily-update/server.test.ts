import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { SECRET, job, sentry, state } = vi.hoisted(() => ({
	SECRET: 'test_cron_secret_at_least_32_characters',
	job: { runDailyUpdate: vi.fn<() => Promise<unknown>>() },
	sentry: {
		withMonitor: vi.fn<(slug: string, callback: () => unknown, config?: unknown) => unknown>(
			(_slug, callback) => callback()
		),
		captureCheckIn: vi.fn<(checkIn: unknown, config?: unknown) => string>(() => 'id')
	},
	state: { db: undefined as unknown }
}));
vi.mock('$app/env/private', () => ({
	CRON_SECRET: SECRET,
	MARKET_DATA_PROVIDERS: ['fake'],
	EODHD_API_KEY: undefined,
	ALPHA_VANTAGE_API_KEY: undefined,
	EODHD_DAILY_CALL_LIMIT: 20,
	ALPHA_VANTAGE_DAILY_CALL_LIMIT: 25,
	MAX_TRACKED_SECURITIES: 15,
	AI_ANALYSIS_PROVIDER: 'fake'
}));
vi.mock('$app/env/public', () => ({ APP_TIME_ZONE: 'America/Vancouver' }));
vi.mock('@sentry/sveltekit', () => sentry);
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/daily-update.js', () => job);
vi.mock('#lib/server/market-data/index.js', () => ({ getMarketData: () => ({}) }));
vi.mock('#lib/server/notifications/index.js', () => ({ alertNotifier: () => ({}) }));

import { saveAppSettings, NOTHING_SAVED } from '#lib/server/app-settings.js';
import { dailyUpdateDayQueries } from '#lib/server/db/queries/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { POST } from './+server';

// America/Vancouver is a fixed UTC-7: 8 pm on Jan 14 is 03:00 UTC on Jan 15.
const AT_8_05_PM = new Date('2027-01-15T03:05:00Z');
const AT_7_05_PM = new Date('2027-01-15T02:05:00Z');
const AT_10_AM = new Date('2027-01-14T17:00:00Z');

function post(headers: Record<string, string> = {}, body?: string) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the handler reads only `request`
	return POST({
		request: new Request('http://localhost/api/cron/daily-update', {
			method: 'POST',
			headers,
			body
		})
	} as Parameters<typeof POST>[0]);
}

const authorized = (body?: string) =>
	post({ authorization: `Bearer ${SECRET}`, 'content-type': 'application/json' }, body);

/** A Daily update that started at `startedAt`: its APP_TIME_ZONE day is claimed. */
function ranAt(startedAt: Date) {
	const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver' }).format(startedAt);
	dailyUpdateDayQueries.claim(day, startedAt);
}

beforeEach(() => {
	state.db = createTestDb();
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(AT_8_05_PM);
	sentry.withMonitor.mockClear();
	sentry.captureCheckIn.mockClear();
	job.runDailyUpdate.mockReset();
	job.runDailyUpdate.mockResolvedValue({
		outcome: 'ok',
		series: 1,
		failedSeries: 0,
		stoppedBy: null
	});
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
});

describe('POST /api/cron/daily-update', () => {
	it('rejects a call without CRON_SECRET, without running the update', async () => {
		const response = await post();

		expect(response.status).toBe(401);
		expect(job.runDailyUpdate).not.toHaveBeenCalled();
	});

	it('rejects a call with the wrong secret', async () => {
		const response = await post({ authorization: 'Bearer not_the_cron_secret_but_32_chars_long' });

		expect(response.status).toBe(401);
		expect(job.runDailyUpdate).not.toHaveBeenCalled();
	});

	it('runs the update at the Daily update time and answers its summary', async () => {
		const response = await authorized();

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			success: true,
			result: { outcome: 'ok', stoppedBy: null }
		});
		expect(job.runDailyUpdate).toHaveBeenCalledOnce();
	});

	it('runs a trigger hours late when today has had no run', async () => {
		vi.setSystemTime(new Date('2027-01-15T06:05:00Z')); // 11:05 pm
		ranAt(new Date('2027-01-14T03:05:00Z')); // yesterday's

		await authorized();

		expect(job.runDailyUpdate).toHaveBeenCalledOnce();
	});
});

describe('the hourly trigger’s no-op', () => {
	it('answers 200 before the Daily update time, running nothing', async () => {
		vi.setSystemTime(AT_7_05_PM);

		const response = await authorized();
		const body = await response.json();

		expect(response.status).toBe(200);
		expect(body).toMatchObject({ success: true, result: { skipped: 'notYet' } });
		// The workflow's jq-check, `.result.stoppedBy == null`, passes.
		expect(body.result.stoppedBy).toBeUndefined();
		expect(job.runDailyUpdate).not.toHaveBeenCalled();
	});

	it('answers 200 after today’s run, running nothing', async () => {
		ranAt(new Date('2027-01-15T03:05:00Z'));
		vi.setSystemTime(new Date('2027-01-15T04:05:00Z'));

		const response = await authorized();

		expect(await response.json()).toMatchObject({ result: { skipped: 'alreadyRan' } });
		expect(job.runDailyUpdate).not.toHaveBeenCalled();
	});

	it('follows a saved Daily update time', async () => {
		saveAppSettings({ ...NOTHING_SAVED, dailyUpdateHour: 22 }, TEST_USER.id);

		const response = await authorized();

		expect(await response.json()).toMatchObject({ result: { skipped: 'notYet' } });
		expect(job.runDailyUpdate).not.toHaveBeenCalled();
	});
});

describe('one run per day', () => {
	it('counts a run that fails as the day’s run, so the next trigger doesn’t retry it', async () => {
		job.runDailyUpdate.mockRejectedValueOnce(new Error('provider down'));
		expect((await authorized()).status).toBe(500);

		vi.setSystemTime(new Date('2027-01-15T04:05:00Z'));
		const response = await authorized();

		expect(await response.json()).toMatchObject({ result: { skipped: 'alreadyRan' } });
		expect(job.runDailyUpdate).toHaveBeenCalledOnce();
	});

	it('runs nothing while a run is in progress, even when forced', async () => {
		let finish = () => {};
		job.runDailyUpdate.mockImplementationOnce(
			() => new Promise((resolve) => (finish = () => resolve({ stoppedBy: null })))
		);
		const first = authorized();
		await vi.waitFor(() => expect(job.runDailyUpdate).toHaveBeenCalledOnce());

		const second = await authorized(JSON.stringify({ force: true }));

		expect(await second.json()).toMatchObject({ result: { skipped: 'running' } });
		finish();
		expect((await first).status).toBe(200);
		expect(job.runDailyUpdate).toHaveBeenCalledOnce();

		// Once it finishes, a forced run goes ahead again.
		await authorized(JSON.stringify({ force: true }));
		expect(job.runDailyUpdate).toHaveBeenCalledTimes(2);
	});
});

describe('a forced run (workflow_dispatch)', () => {
	it('runs at any hour', async () => {
		vi.setSystemTime(AT_10_AM);

		await authorized(JSON.stringify({ force: true }));

		expect(job.runDailyUpdate).toHaveBeenCalledOnce();
	});

	it('runs even after today’s run', async () => {
		ranAt(new Date('2027-01-15T03:05:00Z'));
		vi.setSystemTime(new Date('2027-01-15T04:05:00Z'));

		await authorized(JSON.stringify({ force: true }));

		expect(job.runDailyUpdate).toHaveBeenCalledOnce();
	});

	it('is not forced by `force: false` or a body that isn’t JSON', async () => {
		vi.setSystemTime(AT_10_AM);

		await authorized(JSON.stringify({ force: false }));
		await authorized('not json');

		expect(job.runDailyUpdate).not.toHaveBeenCalled();
	});
});

describe('Sentry check-ins', () => {
	beforeEach(() => {
		vi.stubEnv('NODE_ENV', 'production');
	});

	it('checks in with the saved hour in APP_TIME_ZONE', async () => {
		saveAppSettings({ ...NOTHING_SAVED, dailyUpdateHour: 22 }, TEST_USER.id);
		vi.setSystemTime(new Date('2027-01-15T05:05:00Z')); // 10:05 pm

		await authorized();

		expect(sentry.withMonitor).toHaveBeenCalledWith('invest-daily-update', expect.any(Function), {
			schedule: { type: 'crontab', value: '0 22 * * *' },
			checkinMargin: 30,
			maxRuntime: 10,
			timezone: 'America/Vancouver'
		});
	});

	it('checks in for the scheduled slot when the day’s run was forced earlier', async () => {
		vi.setSystemTime(AT_10_AM);
		await authorized(JSON.stringify({ force: true }));
		sentry.withMonitor.mockClear();

		vi.setSystemTime(AT_8_05_PM);
		await authorized();

		expect(job.runDailyUpdate).toHaveBeenCalledOnce();
		expect(sentry.withMonitor).not.toHaveBeenCalled();
		expect(sentry.captureCheckIn).toHaveBeenCalledWith(
			{ monitorSlug: 'invest-daily-update', status: 'ok' },
			expect.objectContaining({ schedule: { type: 'crontab', value: '0 20 * * *' } })
		);
	});

	it('sends no check-in for a no-op', async () => {
		vi.setSystemTime(AT_7_05_PM);

		await authorized();

		expect(sentry.withMonitor).not.toHaveBeenCalled();
	});
});
