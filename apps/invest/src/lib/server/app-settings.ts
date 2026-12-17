// The glossary **App settings**: the Market data providers and their order, each provider's daily
// call limit, and the Tracked securities cap. Each is read here, never from `$app/env/private`:
// the value saved on Admin → Settings, else the env variable, else that variable's built-in
// default (`src/env.ts`). Everything that needs one of them calls `getAppSettings()` or a helper
// below, so a save takes effect on the next read without a restart.

import {
	ALPHA_VANTAGE_API_KEY,
	ALPHA_VANTAGE_DAILY_CALL_LIMIT,
	EODHD_API_KEY,
	EODHD_DAILY_CALL_LIMIT,
	MARKET_DATA_PROVIDERS,
	MAX_TRACKED_SECURITIES
} from '$app/env/private';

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
		maxTrackedSecurities: saved?.maxTrackedSecurities ?? defaults.maxTrackedSecurities
	};
}

/** The env values (each already its built-in default when unset). */
function envDefaults(): AppSettingValues {
	return {
		marketDataProviders: MARKET_DATA_PROVIDERS,
		eodhdDailyCallLimit: EODHD_DAILY_CALL_LIMIT,
		alphaVantageDailyCallLimit: ALPHA_VANTAGE_DAILY_CALL_LIMIT,
		maxTrackedSecurities: MAX_TRACKED_SECURITIES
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
	maxTrackedSecurities: null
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
	const saved: SavedAppSettings = row
		? {
				marketDataProviders: row.marketDataProviders,
				eodhdDailyCallLimit: row.eodhdDailyCallLimit,
				alphaVantageDailyCallLimit: row.alphaVantageDailyCallLimit,
				maxTrackedSecurities: row.maxTrackedSecurities
			}
		: NOTHING_SAVED;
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

/**
 * The enabled Market data providers in effect, in order, with their keys and daily limits.
 * Throws when they break a provider rule (a saved provider whose API key has since been unset).
 */
export function marketDataProviders(): ProviderConfig[] {
	return configFor(getAppSettings().effective);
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
