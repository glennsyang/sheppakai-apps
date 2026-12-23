// The glossary **App settings**' keys and their "Use default" form fields. The saved type, the
// form schema's checks and the Admin → Settings page build on these; TypeScript checks the rest
// (the column, the form field, the precedence, the save) against them.

/** The App settings that are a whole number of at least 1. */
export const NUMBER_SETTING_KEYS = [
	'eodhdDailyCallLimit',
	'alphaVantageDailyCallLimit',
	'maxTrackedSecurities'
] as const;

/** Every App setting, in the order Admin → Settings shows them. */
const APP_SETTING_KEYS = [
	'marketDataProviders',
	...NUMBER_SETTING_KEYS,
	'dailyUpdateHour',
	'aiAnalysisProvider'
] as const;

export type AppSettingKey = (typeof APP_SETTING_KEYS)[number];

/** A setting's "Use default" form field: on means save null (use the default). */
export type UseDefaultField<K extends AppSettingKey = AppSettingKey> = `${K}UseDefault`;

export const useDefaultField = <K extends AppSettingKey>(key: K): UseDefaultField<K> =>
	`${key}UseDefault`;

/** Each setting's "Use default" form field, each from `isDefault(key)`. */
export function useDefaultFields(
	isDefault: (key: AppSettingKey) => boolean
): Record<UseDefaultField, boolean> {
	return {
		marketDataProvidersUseDefault: isDefault('marketDataProviders'),
		eodhdDailyCallLimitUseDefault: isDefault('eodhdDailyCallLimit'),
		alphaVantageDailyCallLimitUseDefault: isDefault('alphaVantageDailyCallLimit'),
		maxTrackedSecuritiesUseDefault: isDefault('maxTrackedSecurities'),
		dailyUpdateHourUseDefault: isDefault('dailyUpdateHour'),
		aiAnalysisProviderUseDefault: isDefault('aiAnalysisProvider')
	};
}
