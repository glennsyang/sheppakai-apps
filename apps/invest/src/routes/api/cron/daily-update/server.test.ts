import { beforeEach, describe, expect, it, vi } from 'vitest';

const { SECRET, job } = vi.hoisted(() => ({
	SECRET: 'test_cron_secret_at_least_32_characters',
	job: { runDailyUpdate: vi.fn<() => Promise<unknown>>() }
}));
vi.mock('$app/env/private', () => ({ CRON_SECRET: SECRET }));
vi.mock('#lib/server/daily-update.js', () => job);
vi.mock('#lib/server/market-data/index.js', () => ({ getMarketData: () => ({}) }));
vi.mock('#lib/server/notifications/index.js', () => ({ alertNotifier: () => ({}) }));

import { POST } from './+server';

function post(headers: Record<string, string> = {}) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the handler reads only `request`
	return POST({
		request: new Request('http://localhost/api/cron/daily-update', { method: 'POST', headers })
	} as Parameters<typeof POST>[0]);
}

beforeEach(() => {
	job.runDailyUpdate.mockReset();
	job.runDailyUpdate.mockResolvedValue({
		outcome: 'ok',
		series: 1,
		failedSeries: 0,
		stoppedBy: null
	});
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

	it('runs the update and answers its summary', async () => {
		const response = await post({ authorization: `Bearer ${SECRET}` });

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			success: true,
			result: { outcome: 'ok', stoppedBy: null }
		});
	});
});
