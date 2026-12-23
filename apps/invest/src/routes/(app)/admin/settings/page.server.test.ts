import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
	db: undefined as unknown,
	trackedFails: false,
	anthropicApiKey: undefined as string | undefined
}));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('$app/env/private', () => ({
	ADMIN_USER_IDS: '',
	MARKET_DATA_PROVIDERS: ['fake'],
	EODHD_API_KEY: 'eodhd-key',
	ALPHA_VANTAGE_API_KEY: undefined,
	EODHD_DAILY_CALL_LIMIT: 20,
	ALPHA_VANTAGE_DAILY_CALL_LIMIT: 25,
	MAX_TRACKED_SECURITIES: 15,
	AI_ANALYSIS_PROVIDER: 'fake',
	get ANTHROPIC_API_KEY() {
		return state.anthropicApiKey;
	}
}));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

vi.mock('#lib/server/tracked-securities.js', async (importOriginal) => {
	const original = await importOriginal<typeof import('#lib/server/tracked-securities.js')>();
	return {
		...original,
		trackedSecurities: () => {
			if (state.trackedFails) throw new Error('tracked read failed');
			return original.trackedSecurities();
		}
	};
});

import { getAppSettings } from '#lib/server/app-settings.js';
import { dailyUpdateDayQueries } from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { actions, load } from './+page.server';

type TestDb = ReturnType<typeof createTestDb>;

const ADMIN = { ...TEST_USER, role: 'admin' };

/** Every setting on "Use default", with `overrides` on top. */
function fields(overrides: Record<string, string | string[]> = {}): FormData {
	const values: Record<string, string | string[]> = {
		marketDataProvidersUseDefault: 'on',
		eodhdDailyCallLimitUseDefault: 'on',
		alphaVantageDailyCallLimitUseDefault: 'on',
		maxTrackedSecuritiesUseDefault: 'on',
		dailyUpdateHourUseDefault: 'on',
		aiAnalysisProviderUseDefault: 'on',
		...overrides
	};
	const body = new FormData();
	for (const [key, value] of Object.entries(values)) {
		for (const v of [value].flat()) body.append(key, v);
	}
	return body;
}

function save(body: FormData, user: Partial<typeof ADMIN> = ADMIN) {
	const event = actionEvent('/admin/settings', 'save', {}, { user });
	event.request = new Request(event.url, { method: 'POST', body });
	return runAction(actions.save, event);
}

beforeEach(() => {
	state.db = createTestDb();
	state.trackedFails = false;
	state.anthropicApiKey = undefined;
});

function loadPage() {
	const url = new URL('https://invest.example.com/admin/settings');
	const event = {
		request: new Request(url),
		url,
		route: { id: '/(app)/admin/settings' },
		locals: { user: ADMIN }
	};
	return load(event as never) as Promise<Exclude<Awaited<ReturnType<typeof load>>, void>>;
}

describe('the tracked count can’t be read', () => {
	it('the load still shows the saved settings, with no tracked count and no load error', async () => {
		await save(fields({ maxTrackedSecuritiesUseDefault: [], maxTrackedSecurities: '9' }));
		state.trackedFails = true;

		const data = await loadPage();

		expect(data.loadError).toBeUndefined();
		expect(data.form.data).toMatchObject({
			maxTrackedSecuritiesUseDefault: false,
			maxTrackedSecurities: 9
		});
		expect(data.trackedCount).toBeNull();
	});

	it('a save still saves and says so', async () => {
		state.trackedFails = true;

		const result = await save(
			fields({ maxTrackedSecuritiesUseDefault: [], maxTrackedSecurities: '9' })
		);

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(getAppSettings().saved.maxTrackedSecurities).toBe(9);
	});
});

describe('admin settings load', () => {
	it('shows the env values in effect, and every setting on "Use default", with nothing saved', async () => {
		const url = new URL('https://invest.example.com/admin/settings');
		const event = {
			request: new Request(url),
			url,
			route: { id: '/(app)/admin/settings' },
			locals: { user: ADMIN }
		};
		const data = (await load(event as never)) as Exclude<Awaited<ReturnType<typeof load>>, void>;

		expect(data.form.data).toMatchObject({
			marketDataProvidersUseDefault: true,
			marketDataProviders: ['fake'],
			maxTrackedSecuritiesUseDefault: true,
			maxTrackedSecurities: 15
		});
		expect(data.defaults.eodhdDailyCallLimit).toBe(20);
		expect(data.apiKeys).toEqual({ fake: true, eodhd: true, alphavantage: false });
		expect(data.trackedCount).toBe(0);
	});

	it('shows the Daily update time as 8 pm on "Use default", not yet run today', async () => {
		const data = await loadPage();

		expect(data.form.data).toMatchObject({ dailyUpdateHourUseDefault: true, dailyUpdateHour: 20 });
		expect(data.dailyUpdateRanToday).toBe(false);
	});

	it('says when today’s Daily update has already run', async () => {
		recordRunNow();

		expect((await loadPage()).dailyUpdateRanToday).toBe(true);
	});
});

/** A Daily update that started just now, so today has had its run. */
function recordRunNow() {
	const now = new Date();
	const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver' }).format(now);
	dailyUpdateDayQueries.claim(today, now);
}

describe('Daily update time', () => {
	function saveHour(hour: string) {
		const body = fields({ dailyUpdateHour: hour });
		body.delete('dailyUpdateHourUseDefault');
		return save(body);
	}

	it('saves an hour', async () => {
		const result = await saveHour('22');

		expect(result).toMatchObject({
			form: { message: { type: 'success', text: 'Settings saved.' } }
		});
		expect(getAppSettings().saved.dailyUpdateHour).toBe(22);
	});

	it.each(['17', '0', '24', '20.5'])(
		'refuses %s with a field message and saves nothing',
		async (hour) => {
			const result = await saveHour(hour);

			expect(result).toMatchObject({ status: 400 });
			if (!('data' in result)) throw new Error('expected a failure');
			expect(String(result.data?.form.errors.dailyUpdateHour)).toMatch(/6 pm/);
			expect(getAppSettings().saved.dailyUpdateHour).toBeNull();
		}
	);

	it('says a changed time takes effect tomorrow when today’s Daily update already ran', async () => {
		recordRunNow();

		const result = await saveHour('22');

		expect(result).toMatchObject({
			form: { message: { type: 'success', text: expect.stringContaining('takes effect tomorrow') } }
		});
		expect(getAppSettings().saved.dailyUpdateHour).toBe(22);
	});

	it('says nothing about tomorrow when the time in effect is unchanged', async () => {
		recordRunNow();

		const result = await saveHour('20');

		expect(result).toMatchObject({ form: { message: { text: 'Settings saved.' } } });
	});
});

describe('AI analysis provider', () => {
	function saveProvider(provider?: string) {
		const body = fields(provider === undefined ? {} : { aiAnalysisProvider: provider });
		body.delete('aiAnalysisProviderUseDefault');
		return save(body);
	}

	it('loads as the env value on "Use default", then as the saved one', async () => {
		expect((await loadPage()).form.data).toMatchObject({
			aiAnalysisProviderUseDefault: true,
			aiAnalysisProvider: 'fake'
		});

		await saveProvider('off');

		expect((await loadPage()).form.data).toMatchObject({
			aiAnalysisProviderUseDefault: false,
			aiAnalysisProvider: 'off'
		});
	});

	it.each(['off', 'fake'])('saves %s with no Anthropic API key', async (provider) => {
		expect(await saveProvider(provider)).toMatchObject({ form: { message: { type: 'success' } } });
		expect(getAppSettings().saved.aiAnalysisProvider).toBe(provider);
	});

	it('refuses Claude with no API key, with the message on its field, and saves nothing', async () => {
		const result = await saveProvider('claude');

		expect(result).toMatchObject({
			status: 400,
			data: {
				form: {
					message: { type: 'error', text: 'Claude needs ANTHROPIC_API_KEY, which isn’t set' },
					errors: { aiAnalysisProvider: ['Claude needs ANTHROPIC_API_KEY, which isn’t set'] }
				}
			}
		});
		expect(getAppSettings().saved.aiAnalysisProvider).toBeNull();
	});

	it('saves Claude with its API key', async () => {
		state.anthropicApiKey = 'anthropic-key';

		expect(await saveProvider('claude')).toMatchObject({ form: { message: { type: 'success' } } });
		expect(getAppSettings().saved.aiAnalysisProvider).toBe('claude');
	});

	it.each([undefined, 'gemini'])('refuses %s and saves nothing', async (provider) => {
		const result = await saveProvider(provider);

		expect(result).toMatchObject({ status: 400 });
		expect(result.data?.form.errors.aiAnalysisProvider).toBeDefined();
		expect(getAppSettings().updatedAt).toBeNull();
	});
});

describe('admin settings load failure', () => {
	it('shows the env defaults with a load error when the settings can’t be read', async () => {
		state.db = undefined;
		const url = new URL('https://invest.example.com/admin/settings');
		const event = {
			request: new Request(url),
			url,
			route: { id: '/(app)/admin/settings' },
			locals: { user: ADMIN }
		};

		const data = (await load(event as never)) as Exclude<Awaited<ReturnType<typeof load>>, void>;

		expect(data.loadError).toBeDefined();
		expect(data.form.data).toMatchObject({
			maxTrackedSecuritiesUseDefault: true,
			maxTrackedSecurities: 15
		});
	});
});

describe('admin settings save', () => {
	it('is admin-only', async () => {
		const result = await save(
			fields({ maxTrackedSecuritiesUseDefault: [], maxTrackedSecurities: '9' }),
			{
				...ADMIN,
				role: 'user'
			}
		);

		expect(result).toMatchObject({ status: 403 });
		expect(getAppSettings().saved.maxTrackedSecurities).toBeNull();
	});

	it('saves each setting, and "Use default" as null', async () => {
		const body = fields({
			marketDataProvidersUseDefault: [],
			marketDataProviders: ['eodhd', 'fake'],
			eodhdDailyCallLimitUseDefault: [],
			eodhdDailyCallLimit: '100',
			maxTrackedSecuritiesUseDefault: [],
			maxTrackedSecurities: '12'
		});
		body.delete('marketDataProvidersUseDefault');
		body.delete('eodhdDailyCallLimitUseDefault');
		body.delete('maxTrackedSecuritiesUseDefault');

		const result = await save(body);

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(getAppSettings().saved).toEqual({
			marketDataProviders: ['eodhd', 'fake'],
			eodhdDailyCallLimit: 100,
			alphaVantageDailyCallLimit: null,
			maxTrackedSecurities: 12,
			dailyUpdateHour: null,
			aiAnalysisProvider: null
		});
	});

	it.each([
		[[], 'Enable at least one market data provider'],
		[['alphavantage', 'fake'], 'alphavantage can’t be the first market data provider'],
		[['eodhd', 'alphavantage'], 'alphavantage needs ALPHA_VANTAGE_API_KEY']
	])('refuses providers %j with a field message and saves nothing', async (providers, reason) => {
		const body = fields({ marketDataProviders: providers });
		body.delete('marketDataProvidersUseDefault');

		const result = await save(body);

		expect(result).toMatchObject({ status: 400 });
		expect(result.data?.form.message).toEqual({
			type: 'error',
			text: expect.stringContaining(reason)
		});
		expect(result.data?.form.errors.marketDataProviders).toEqual(
			expect.objectContaining({ _errors: [expect.stringContaining(reason)] })
		);
		expect(getAppSettings().saved.marketDataProviders).toBeNull();
	});

	it.each([
		['maxTrackedSecurities', 'maxTrackedSecuritiesUseDefault'],
		['eodhdDailyCallLimit', 'eodhdDailyCallLimitUseDefault'],
		['alphaVantageDailyCallLimit', 'alphaVantageDailyCallLimitUseDefault']
	] as const)('refuses %s of 0, 2.5 or blank and saves nothing', async (field, useDefault) => {
		for (const value of ['0', '2.5', '']) {
			const body = fields({ [field]: value });
			body.delete(useDefault);

			const result = await save(body);

			expect(result).toMatchObject({ status: 400 });
			expect(result.data?.form.errors[field]).toBeDefined();
			expect(getAppSettings().saved[field]).toBeNull();
		}
	});

	it('answers a failed save with an error message', async () => {
		state.db = undefined;
		const body = fields({ maxTrackedSecurities: '9' });
		body.delete('maxTrackedSecuritiesUseDefault');

		const result = await save(body);

		expect(result).toMatchObject({ status: 500, data: { form: { message: { type: 'error' } } } });
	});

	it('saves a cap below the tracked count with a warning', async () => {
		const db = state.db as TestDb;
		db.insert(schema.security)
			.values(
				['A', 'B', 'C'].map((ticker) => ({
					id: `sec-${ticker}`,
					ticker,
					market: 'TSX' as const,
					name: ticker,
					type: 'stock' as const,
					currency: 'CAD' as const
				}))
			)
			.run();
		db.insert(schema.watchlistEntry)
			.values(
				['A', 'B', 'C'].map((ticker) => ({
					userId: TEST_USER.id,
					securityId: `sec-${ticker}`,
					addedDate: '2026-12-01'
				}))
			)
			.run();
		const body = fields({ maxTrackedSecurities: '2' });
		body.delete('maxTrackedSecuritiesUseDefault');

		const result = await save(body);

		expect(result).toMatchObject({
			form: {
				message: {
					type: 'warning',
					text: expect.stringContaining(
						'3 tracked now; new ones will be refused until you’re under 2'
					)
				}
			}
		});
		expect(getAppSettings().saved.maxTrackedSecurities).toBe(2);
	});
});
