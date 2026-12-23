import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
	db: undefined as unknown,
	aiAnalysisProvider: 'fake',
	anthropicApiKey: undefined as string | undefined
}));
const logError = vi.hoisted(() => vi.fn<(...args: unknown[]) => void>());
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('$app/env/private', () => ({
	MARKET_DATA_PROVIDERS: ['fake'],
	EODHD_API_KEY: 'eodhd-key',
	ALPHA_VANTAGE_API_KEY: undefined,
	EODHD_DAILY_CALL_LIMIT: 20,
	ALPHA_VANTAGE_DAILY_CALL_LIMIT: 25,
	MAX_TRACKED_SECURITIES: 15,
	get AI_ANALYSIS_PROVIDER() {
		return state.aiAnalysisProvider;
	},
	get ANTHROPIC_API_KEY() {
		return state.anthropicApiKey;
	}
}));
vi.mock('#lib/server/logger.js', () => ({
	logger: { info: vi.fn<() => void>(), error: logError }
}));

import { appSettingsQueries } from '#lib/server/db/queries/appSettings.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { writeWatch } from '#lib/server/watchlist.js';

import {
	aiAnalysisProvider,
	getAppSettings,
	effectiveAppSettings,
	marketDataProviders,
	maxTrackedSecurities,
	saveAppSettings
} from './app-settings';

const NONE_SAVED = {
	marketDataProviders: null,
	eodhdDailyCallLimit: null,
	alphaVantageDailyCallLimit: null,
	maxTrackedSecurities: null,
	dailyUpdateHour: null,
	aiAnalysisProvider: null
};

const ENV = {
	marketDataProviders: ['fake' as const],
	eodhdDailyCallLimit: 20,
	alphaVantageDailyCallLimit: 25,
	maxTrackedSecurities: 15,
	dailyUpdateHour: 20,
	aiAnalysisProvider: 'fake' as const
};

beforeEach(() => {
	logError.mockClear();
	state.aiAnalysisProvider = 'fake';
	state.anthropicApiKey = undefined;
	state.db = createTestDb();
});

describe('effectiveAppSettings', () => {
	it('uses the env values when nothing is saved', () => {
		expect(effectiveAppSettings(undefined, ENV)).toEqual(ENV);
		expect(effectiveAppSettings(NONE_SAVED, ENV)).toEqual(ENV);
	});

	it('uses each saved value over the env one, field by field', () => {
		expect(
			effectiveAppSettings(
				{
					...NONE_SAVED,
					marketDataProviders: ['eodhd', 'fake'],
					maxTrackedSecurities: 8,
					dailyUpdateHour: 22,
					aiAnalysisProvider: 'off'
				},
				ENV
			)
		).toEqual({
			marketDataProviders: ['eodhd', 'fake'],
			eodhdDailyCallLimit: 20,
			alphaVantageDailyCallLimit: 25,
			maxTrackedSecurities: 8,
			dailyUpdateHour: 22,
			aiAnalysisProvider: 'off'
		});
	});
});

describe('getAppSettings', () => {
	it('with no App settings row, every value is the env one and nothing is saved', () => {
		expect(getAppSettings()).toEqual({
			effective: ENV,
			defaults: ENV,
			saved: NONE_SAVED,
			apiKeys: { fake: true, eodhd: true, alphavantage: false },
			updatedAt: null,
			updatedBy: null
		});
		expect(maxTrackedSecurities()).toBe(15);
		expect(marketDataProviders()).toEqual([{ name: 'fake', dailyLimit: 20 }]);
	});
});

describe('aiAnalysisProvider', () => {
	it('is the env value with nothing saved, and a saved value overrides it', () => {
		state.aiAnalysisProvider = 'off';
		expect(aiAnalysisProvider()).toBe('off');

		saveAppSettings({ ...NONE_SAVED, aiAnalysisProvider: 'fake' }, TEST_USER.id);
		expect(aiAnalysisProvider()).toBe('fake');

		saveAppSettings(NONE_SAVED, TEST_USER.id);
		expect(aiAnalysisProvider()).toBe('off');
	});

	it('is off when a saved Claude has since lost its API key', () => {
		state.anthropicApiKey = 'anthropic-key';
		saveAppSettings({ ...NONE_SAVED, aiAnalysisProvider: 'claude' }, TEST_USER.id);
		expect(aiAnalysisProvider()).toBe('claude');

		state.anthropicApiKey = undefined;
		expect(aiAnalysisProvider()).toBe('off');
		expect(logError).toHaveBeenCalledOnce();
	});

	it('is off, with an error logged, when the settings can’t be read', () => {
		state.db = undefined;

		expect(aiAnalysisProvider()).toBe('off');
		expect(logError).toHaveBeenCalledOnce();
	});

	it('is Claude only with its API key; without one it is off, logged once', () => {
		state.aiAnalysisProvider = 'claude';
		state.anthropicApiKey = 'anthropic-key';
		expect(aiAnalysisProvider()).toBe('claude');
		expect(logError).not.toHaveBeenCalled();

		state.anthropicApiKey = undefined;
		expect(aiAnalysisProvider()).toBe('off');
		expect(aiAnalysisProvider()).toBe('off');
		expect(logError).toHaveBeenCalledOnce();
	});
});

describe('saveAppSettings', () => {
	const NOW = new Date('2026-12-16T12:00:00Z');

	it('saves the values, and who saved them when, and every reader then uses them', () => {
		const result = saveAppSettings(
			{
				marketDataProviders: ['eodhd', 'fake'],
				eodhdDailyCallLimit: 100,
				alphaVantageDailyCallLimit: null,
				maxTrackedSecurities: 12,
				dailyUpdateHour: null,
				aiAnalysisProvider: null
			},
			TEST_USER.id,
			NOW
		);

		expect(result).toEqual({ ok: true });
		expect(getAppSettings()).toMatchObject({
			effective: {
				marketDataProviders: ['eodhd', 'fake'],
				eodhdDailyCallLimit: 100,
				alphaVantageDailyCallLimit: 25,
				maxTrackedSecurities: 12
			},
			saved: { alphaVantageDailyCallLimit: null, maxTrackedSecurities: 12 },
			updatedAt: NOW,
			updatedBy: TEST_USER.name
		});
		expect(maxTrackedSecurities()).toBe(12);
		expect(marketDataProviders()).toEqual([
			{ name: 'eodhd', apiKey: 'eodhd-key', dailyLimit: 100 },
			{ name: 'fake', dailyLimit: 20 }
		]);
	});

	it('"Use default" saves null, so the env value is in effect again', () => {
		saveAppSettings({ ...NONE_SAVED, maxTrackedSecurities: 8 }, TEST_USER.id, NOW);
		saveAppSettings(NONE_SAVED, TEST_USER.id, NOW);

		expect(getAppSettings().saved).toEqual(NONE_SAVED);
		expect(maxTrackedSecurities()).toBe(15);
	});

	it.each([
		[[], 'Enable at least one market data provider'],
		[['alphavantage', 'eodhd'], 'alphavantage can’t be the first market data provider'],
		[['eodhd', 'alphavantage'], 'alphavantage needs ALPHA_VANTAGE_API_KEY, which isn’t set']
	] as const)('refuses providers %j and saves nothing', (providers, reason) => {
		const result = saveAppSettings(
			{ ...NONE_SAVED, marketDataProviders: [...providers], maxTrackedSecurities: 3 },
			TEST_USER.id,
			NOW
		);

		expect(result).toEqual({
			ok: false,
			field: 'marketDataProviders',
			reason: expect.stringContaining(reason)
		});
		expect(getAppSettings().saved).toEqual(NONE_SAVED);
	});

	it('refuses Claude without its API key and saves nothing', () => {
		const result = saveAppSettings(
			{ ...NONE_SAVED, aiAnalysisProvider: 'claude', maxTrackedSecurities: 3 },
			TEST_USER.id,
			NOW
		);

		expect(result).toEqual({
			ok: false,
			field: 'aiAnalysisProvider',
			reason: 'Claude needs ANTHROPIC_API_KEY, which isn’t set'
		});
		expect(getAppSettings().saved).toEqual(NONE_SAVED);
	});

	it.each(['off', 'fake'] as const)('saves %s with no Anthropic API key', (provider) => {
		const values = { ...NONE_SAVED, aiAnalysisProvider: provider };

		expect(saveAppSettings(values, TEST_USER.id, NOW)).toEqual({ ok: true });
		expect(getAppSettings().saved.aiAnalysisProvider).toBe(provider);
	});

	it('still saves other settings when only the env provider is Claude without its key', () => {
		state.aiAnalysisProvider = 'claude';
		const values = { ...NONE_SAVED, maxTrackedSecurities: 8 };

		expect(saveAppSettings(values, TEST_USER.id, NOW)).toEqual({ ok: true });
	});
});

describe('marketDataProviders', () => {
	const ENV_PROVIDERS = [{ name: 'fake', dailyLimit: 20 }];

	beforeEach(() => {
		// A good read clears the failure an earlier test logged, so each test's is logged afresh.
		marketDataProviders();
		logError.mockClear();
	});

	it('logs and falls back to the env providers when a saved provider has lost its API key', () => {
		// Saved while ALPHA_VANTAGE_API_KEY was set; it has since been unset.
		appSettingsQueries.save(
			{ ...NONE_SAVED, marketDataProviders: ['eodhd', 'alphavantage'], eodhdDailyCallLimit: 9 },
			TEST_USER.id,
			new Date()
		);

		expect(marketDataProviders()).toEqual(ENV_PROVIDERS);
		expect(logError).toHaveBeenCalledWith(
			'Saved App settings not used; using the env Market data providers',
			expect.objectContaining({
				message: 'alphavantage needs ALPHA_VANTAGE_API_KEY, which isn’t set'
			})
		);
	});

	it('logs and falls back to the env providers when the settings can’t be read', () => {
		state.db = undefined;

		expect(marketDataProviders()).toEqual(ENV_PROVIDERS);
		expect(logError).toHaveBeenCalledOnce();
	});

	it('logs the same failure once, not on every call', () => {
		state.db = undefined;
		marketDataProviders();
		marketDataProviders();

		expect(logError).toHaveBeenCalledOnce();
	});
});

describe('a Tracked securities cap lowered below the tracked count', () => {
	const watch = (securityId: string) =>
		writeWatch(
			TEST_USER.id,
			{ kind: 'create', values: { securityId, targetPrice: '', note: '', alsoAlert: false } },
			{ maxTracked: maxTrackedSecurities(), today: '2026-12-16' }
		);

	it('refuses a new tracked security and keeps the ones already tracked', () => {
		const db = state.db as ReturnType<typeof createTestDb>;
		db.insert(schema.security)
			.values(
				['A', 'B', 'C', 'D'].map((ticker) => ({
					id: `sec-${ticker}`,
					ticker,
					market: 'TSX' as const,
					name: ticker,
					type: 'stock' as const,
					currency: 'CAD' as const
				}))
			)
			.run();
		for (const id of ['sec-A', 'sec-B', 'sec-C']) expect(watch(id)).toMatchObject({ ok: true });

		saveAppSettings({ ...NONE_SAVED, maxTrackedSecurities: 2 }, TEST_USER.id);

		expect(watch('sec-D')).toMatchObject({ ok: false, status: 409 });
		expect(db.select().from(schema.watchlistEntry).all()).toHaveLength(3);
	});
});
