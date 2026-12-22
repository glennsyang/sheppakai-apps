// The glossary **App settings**: the Market data providers and their order, each provider's daily
// call limit, the Tracked securities cap and the Daily update time. Each is read here, never from
// `$app/env/private`: the value saved on Admin → Settings, else the env variable, else that
// variable's built-in default (`src/env.ts`); the Daily update time has no env variable, only 8 pm.
// Everything that needs one of them calls `getAppSettings()` or a helper below, so a save takes
// effect on the next read without a restart.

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

/** The App settings in effect, or the env values they fall back to. */
type AppSettingValues = {
	[K in keyof SavedAppSettings]: NonNullable<SavedAppSettings[K]>;
};

/** Each saved value, else the env (or default) one. */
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
		dailyUpdateHour: saved?.dailyUpdateHour ?? defaults.dailyUpdateHour
	};
}

/** The env values (each already its built-in default when unset), and the 8 pm Daily update time. */
function envDefaults(): AppSettingValues {
	return {
		marketDataProviders: MARKET_DATA_PROVIDERS,
		eodhdDailyCallLimit: EODHD_DAILY_CALL_LIMIT,
		alphaVantageDailyCallLimit: ALPHA_VANTAGE_DAILY_CALL_LIMIT,
		maxTrackedSecurities: MAX_TRACKED_SECURITIES,
		dailyUpdateHour: DEFAULT_DAILY_UPDATE_HOUR
	};
}

/** The provider rules' input: App setting values plus the API keys, which stay in env. */
function configFor(values: AppSettingValues) {
	return resolveMarketDataConfig({
		MARKET_DATA_PROVIDERS: values.marketDataProviders,
		EODHD_API_KEY,
		EODHD_DAILY_CALL_LIMIT: values.eodhdDailyCallLimit,
		ALPHA_VANTAGE_API_KEY,
		ALPHA_VANTAGE_DAILY_CALL_LIMIT: values.alphaVantageDailyCallLimit
	});
}

/** Nothing saved: every App setting on "Use default". */
export const NOTHING_SAVED: SavedAppSettings = {
	marketDataProviders: null,
	eodhdDailyCallLimit: null,
	alphaVantageDailyCallLimit: null,
	maxTrackedSecurities: null,
	dailyUpdateHour: null
};

/** What needs no database: the env values and which providers have their API key. */
export function envAppSettings() {
	const apiKeys: Record<ProviderName, boolean> = {
		fake: true,
		eodhd: Boolean(EODHD_API_KEY),
		alphavantage: Boolean(ALPHA_VANTAGE_API_KEY)
	};
	return { defaults: envDefaults(), apiKeys };
}

/**
 * The App settings in effect, the env values they fall back to (for the form's "default"), what
 * is saved, which providers have their API key, and who last saved them when.
 */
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

/** The Tracked securities cap in effect. */
export function maxTrackedSecurities(): number {
	return getAppSettings().effective.maxTrackedSecurities;
}

/** The Daily update time in effect: a whole hour in `APP_TIME_ZONE`. */
export function dailyUpdateHour(): number {
	return getAppSettings().effective.dailyUpdateHour;
}

// Every dashboard load asks for the provider, so a missing key is logged once, not each time.
let missingKeyLogged = false;

/**
 * The AI analysis provider in effect: `off`, with an error logged, when it is `claude` and
 * `ANTHROPIC_API_KEY` isn't set. Not saved on Admin → Settings yet: always the env value.
 */
export function aiAnalysisProvider(): AiAnalysisProvider {
	if (AI_ANALYSIS_PROVIDER !== 'claude' || ANTHROPIC_API_KEY) {
		missingKeyLogged = false;
		return AI_ANALYSIS_PROVIDER;
	}
	if (!missingKeyLogged) {
		missingKeyLogged = true;
		logger.error('AI analysis is off: the provider is claude but ANTHROPIC_API_KEY isn’t set');
	}
	return 'off';
}

// The last reason the saved App settings weren't used, so each is logged once, not on every call.
let lastFallbackReason: string | undefined;

/**
 * The enabled Market data providers in effect, in order, with their keys and daily limits. When
 * the saved App settings can't be read, or their providers break a rule (a saved provider whose
 * API key has since been unset), this logs an error and uses the env values instead, so the
 * server still starts and Admin → Settings can fix them. Throws only when the env values
 * themselves break a rule, which stops the server starting (`init`).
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

type SaveResult = { ok: true } | { ok: false; reason: string };

/**
 * Saves the App settings (null for "use the env value"), unless the providers they put in effect
 * break a provider rule; then nothing is saved and `reason` is the rule's message.
 */
export function saveAppSettings(
	values: SavedAppSettings,
	userId: string,
	now = new Date()
): SaveResult {
	try {
		configFor(effectiveAppSettings(values, envDefaults()));
	} catch (err) {
		return { ok: false, reason: err instanceof Error ? err.message : String(err) };
	}
	appSettingsQueries.save(values, userId, now);
	return { ok: true };
}
