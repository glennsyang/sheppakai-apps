import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('$app/env/private', () => ({
	MARKET_DATA_PROVIDERS: ['fake'],
	EODHD_API_KEY: 'eodhd-key',
	ALPHA_VANTAGE_API_KEY: undefined,
	EODHD_DAILY_CALL_LIMIT: 20,
	ALPHA_VANTAGE_DAILY_CALL_LIMIT: 25,
	MAX_TRACKED_SECURITIES: 15,
	AI_ANALYSIS_PROVIDER: 'fake'
}));

import { saveAppSettings } from '#lib/server/app-settings.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { getMarketData } from './index';

beforeEach(() => {
	state.db = createTestDb();
});

describe('getMarketData', () => {
	it('keeps one seam until App settings change, then the next call builds it again', async () => {
		const first = getMarketData();
		expect(getMarketData()).toBe(first);
		expect(await first.callsLeftByProvider()).toEqual({ fake: 20 });

		saveAppSettings(
			{
				marketDataProviders: ['eodhd', 'fake'],
				eodhdDailyCallLimit: 7,
				alphaVantageDailyCallLimit: null,
				maxTrackedSecurities: null,
				dailyUpdateHour: null,
				aiAnalysisProvider: null
			},
			TEST_USER.id
		);

		const rebuilt = getMarketData();
		expect(rebuilt).not.toBe(first);
		expect(await rebuilt.callsLeftByProvider()).toEqual({ eodhd: 7, fake: 20 });
		expect(getMarketData()).toBe(rebuilt);
	});
});
