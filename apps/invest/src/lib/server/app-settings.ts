// Read App settings here, never from `$app/env/private`: a saved value overrides the env one and
// takes effect without a restart.

import {
	AI_ANALYSIS_PROVIDER,
	ALPHA_VANTAGE_API_KEY,
	ALPHA_VANTAGE_DAILY_CALL_LIMIT,
	ANTHROPIC_API_KEY,
	EODHD_API_KEY,
	EODHD_DAILY_CALL_LIMIT,
	MARKET_DATA_PROVIDERS,
	MAX_TRACKED_SECURITIES
} from '$app/env/private';

import type { AiAnalysisProvider } from '#lib/ai-analysis.js';
import { DEFAULT_DAILY_UPDATE_HOUR } from '#lib/daily-update-time.js';
import { logger } from '#lib/server/logger.js';

import { appSettingsQueries, type SavedAppSettings } from './db/queries/appSettings';
import {
	type ProviderConfig,
	type ProviderName,
	resolveMarketDataConfig
} from './market-data/config';

export type { SavedAppSettings };

type AppSettingValues = {
	[K in keyof SavedAppSettings]: NonNullable<SavedAppSettings[K]>;
};

export function effectiveAppSettings(
	saved: SavedAppSettings | undefined,
	defaults: AppSettingValues
): AppSettingValues {
	return {
		marketDataProviders: saved?.marketDataProviders ?? defaults.marketDataProviders,
		eodhdDailyCallLimit: saved?.eodhdDailyCallLimit ?? defaults.eodhdDailyCallLimit,
		alphaVantageDailyCallLimit:
			saved?.alphaVantageDailyCallLimit ?? defaults.alphaVantageDailyCallLimit,
		maxTrackedSecurities: saved?.maxTrackedSecurities ?? defaults.maxTrackedSecurities,
		dailyUpdateHour: saved?.dailyUpdateHour ?? defaults.dailyUpdateHour,
		aiAnalysisProvider: saved?.aiAnalysisProvider ?? defaults.aiAnalysisProvider
	};
}

function envDefaults(): AppSettingValues {
	return {
		marketDataProviders: MARKET_DATA_PROVIDERS,
		eodhdDailyCallLimit: EODHD_DAILY_CALL_LIMIT,
		alphaVantageDailyCallLimit: ALPHA_VANTAGE_DAILY_CALL_LIMIT,
		maxTrackedSecurities: MAX_TRACKED_SECURITIES,
		dailyUpdateHour: DEFAULT_DAILY_UPDATE_HOUR,
		aiAnalysisProvider: AI_ANALYSIS_PROVIDER
	};
}

function configFor(values: AppSettingValues) {
	return resolveMarketDataConfig({
		MARKET_DATA_PROVIDERS: values.marketDataProviders,
		EODHD_API_KEY,
		EODHD_DAILY_CALL_LIMIT: values.eodhdDailyCallLimit,
		ALPHA_VANTAGE_API_KEY,
		ALPHA_VANTAGE_DAILY_CALL_LIMIT: values.alphaVantageDailyCallLimit
	});
}

export const NOTHING_SAVED: SavedAppSettings = {
	marketDataProviders: null,
	eodhdDailyCallLimit: null,
	alphaVantageDailyCallLimit: null,
	maxTrackedSecurities: null,
	dailyUpdateHour: null,
	aiAnalysisProvider: null
};

export function envAppSettings() {
	const apiKeys: Record<ProviderName, boolean> = {
		fake: true,
		eodhd: Boolean(EODHD_API_KEY),
		alphavantage: Boolean(ALPHA_VANTAGE_API_KEY)
	};
	return { defaults: envDefaults(), apiKeys };
}

export function getAppSettings() {
	const row = appSettingsQueries.get();
	const { defaults, apiKeys } = envAppSettings();
	const saved: SavedAppSettings = row?.settings ?? NOTHING_SAVED;
	return {
		effective: effectiveAppSettings(saved, defaults),
		defaults,
		saved,
		apiKeys,
		updatedAt: row?.updatedAt ?? null,
		updatedBy: row?.updatedBy ?? null
	};
}

export type AppSettings = ReturnType<typeof getAppSettings>;

export function maxTrackedSecurities(): number {
	return getAppSettings().effective.maxTrackedSecurities;
}

export function dailyUpdateHour(): number {
	return getAppSettings().effective.dailyUpdateHour;
}

function aiAnalysisProviderProblem(provider: AiAnalysisProvider | null): string | null {
	return provider === 'claude' && !ANTHROPIC_API_KEY
		? 'Claude needs ANTHROPIC_API_KEY, which isn’t set'
		: null;
}

// Log each reason once: every dashboard load asks.
let lastAiAnalysisProblem: string | null = null;

/**
 * `off` when Claude has no API key or the App settings can't be read: the env value could be the
 * paid provider an admin turned off. Never throws.
 */
export function aiAnalysisProvider(): AiAnalysisProvider {
	let provider: AiAnalysisProvider = 'off';
	let problem: string | null;
	let error: unknown;
	try {
		provider = getAppSettings().effective.aiAnalysisProvider;
		problem = aiAnalysisProviderProblem(provider);
	} catch (err) {
		error = err;
		problem = err instanceof Error ? err.message : String(err);
	}
	if (problem && problem !== lastAiAnalysisProblem) {
		logger.error(`AI analysis is off: ${problem}`, error);
	}
	lastAiAnalysisProblem = problem;
	return problem ? 'off' : provider;
}

// Log each reason once: every dashboard load asks.
let lastFallbackReason: string | undefined;

/**
 * Falls back to the env values when the saved ones are unreadable or break a rule, so Admin →
 * Settings can fix them. Throws only when the env values break one.
 */
export function marketDataProviders(): ProviderConfig[] {
	try {
		const providers = configFor(getAppSettings().effective);
		lastFallbackReason = undefined;
		return providers;
	} catch (err) {
		const reason = err instanceof Error ? err.message : String(err);
		if (reason !== lastFallbackReason) {
			lastFallbackReason = reason;
			logger.error('Saved App settings not used; using the env Market data providers', err);
		}
		return configFor(envDefaults());
	}
}

type SaveResult =
	| { ok: true }
	| { ok: false; field: 'marketDataProviders' | 'aiAnalysisProvider'; reason: string };

/**
 * An env `claude` with no key isn't refused: it already acts as off, and must not block saving the
 * other settings.
 */
export function saveAppSettings(
	values: SavedAppSettings,
	userId: string,
	now = new Date()
): SaveResult {
	try {
		configFor(effectiveAppSettings(values, envDefaults()));
	} catch (err) {
		return {
			ok: false,
			field: 'marketDataProviders',
			reason: err instanceof Error ? err.message : String(err)
		};
	}
	const problem = aiAnalysisProviderProblem(values.aiAnalysisProvider);
	if (problem) return { ok: false, field: 'aiAnalysisProvider', reason: problem };
	appSettingsQueries.save(values, userId, now);
	return { ok: true };
}
