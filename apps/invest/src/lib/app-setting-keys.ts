// The glossary **App settings**, named once. The table, the queries, the form schema, the
// Admin → Settings page and `#lib/server/app-settings` all build their per-setting fields from
// these keys, so adding a setting means adding its key here (and its column).

/** The App settings that are a whole number of at least 1. */
export const NUMBER_SETTING_KEYS = [
	'eodhdDailyCallLimit',
	'alphaVantageDailyCallLimit',
	'maxTrackedSecurities'
] as const;

/** Every App setting, in the order Admin → Settings shows them. */
export const APP_SETTING_KEYS = ['marketDataProviders', ...NUMBER_SETTING_KEYS] as const;

export type AppSettingKey = (typeof APP_SETTING_KEYS)[number];
export type NumberSettingKey = (typeof NUMBER_SETTING_KEYS)[number];

/** A setting's "Use default" form field: on means save null (use the env value). */
export type UseDefaultField<K extends AppSettingKey = AppSettingKey> = `${K}UseDefault`;

export const useDefaultField = <K extends AppSettingKey>(key: K): UseDefaultField<K> =>
	`${key}UseDefault`;

/** An object with one entry per App setting, each from `valueOf(key)`. */
export function perSetting<T extends Record<AppSettingKey, unknown>>(
	valueOf: (key: AppSettingKey) => T[AppSettingKey]
): T {
	return Object.fromEntries(APP_SETTING_KEYS.map((key) => [key, valueOf(key)])) as T;
}
