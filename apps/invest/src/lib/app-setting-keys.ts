export const NUMBER_SETTING_KEYS = [
	'eodhdDailyCallLimit',
	'alphaVantageDailyCallLimit',
	'maxTrackedSecurities'
] as const;

const APP_SETTING_KEYS = [
	'marketDataProviders',
	...NUMBER_SETTING_KEYS,
	'dailyUpdateHour',
	'aiAnalysisProvider'
] as const;

export type AppSettingKey = (typeof APP_SETTING_KEYS)[number];

export type UseDefaultField<K extends AppSettingKey = AppSettingKey> = `${K}UseDefault`;

export const useDefaultField = <K extends AppSettingKey>(key: K): UseDefaultField<K> =>
	`${key}UseDefault`;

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
