import { describe, expect, it } from 'vitest';

import { resolveMarketDataConfig } from './config';

const env = {
	MARKET_DATA_PROVIDERS: ['fake' as const],
	EODHD_API_KEY: undefined,
	EODHD_DAILY_CALL_LIMIT: 20,
	ALPHA_VANTAGE_API_KEY: undefined,
	ALPHA_VANTAGE_DAILY_CALL_LIMIT: 25
};

describe('resolveMarketDataConfig', () => {
	it('refuses an enabled eodhd provider without an API key', () => {
		expect(() =>
			resolveMarketDataConfig({ ...env, MARKET_DATA_PROVIDERS: ['fake', 'eodhd'] })
		).toThrow('eodhd needs EODHD_API_KEY, which isn’t set');
	});

	it('uses the key and daily limit for the eodhd provider', () => {
		expect(
			resolveMarketDataConfig({
				...env,
				MARKET_DATA_PROVIDERS: ['eodhd'],
				EODHD_API_KEY: 'key-123',
				EODHD_DAILY_CALL_LIMIT: 50
			})
		).toEqual([{ name: 'eodhd', apiKey: 'key-123', dailyLimit: 50 }]);
	});

	it('runs the fake provider with no key, on the EODHD free plan’s 20 calls', () => {
		expect(resolveMarketDataConfig(env)).toEqual([{ name: 'fake', dailyLimit: 20 }]);
	});

	it('keeps the providers in the order given', () => {
		expect(
			resolveMarketDataConfig({
				...env,
				MARKET_DATA_PROVIDERS: ['eodhd', 'fake'],
				EODHD_API_KEY: 'key-123'
			}).map((provider) => provider.name)
		).toEqual(['eodhd', 'fake']);
	});

	it('refuses an enabled alphavantage provider without an API key', () => {
		expect(() =>
			resolveMarketDataConfig({
				...env,
				MARKET_DATA_PROVIDERS: ['eodhd', 'alphavantage'],
				EODHD_API_KEY: 'key-123'
			})
		).toThrow('alphavantage needs ALPHA_VANTAGE_API_KEY, which isn’t set');
	});

	it('gives each real provider its own key and daily limit', () => {
		expect(
			resolveMarketDataConfig({
				...env,
				MARKET_DATA_PROVIDERS: ['eodhd', 'alphavantage'],
				EODHD_API_KEY: 'key-123',
				ALPHA_VANTAGE_API_KEY: 'av-456'
			})
		).toEqual([
			{ name: 'eodhd', apiKey: 'key-123', dailyLimit: 20 },
			{ name: 'alphavantage', apiKey: 'av-456', dailyLimit: 25 }
		]);
	});

	it('refuses alphavantage first, where it would get every Backfill and the splits', () => {
		expect(() =>
			resolveMarketDataConfig({
				...env,
				MARKET_DATA_PROVIDERS: ['alphavantage', 'eodhd'],
				EODHD_API_KEY: 'key-123',
				ALPHA_VANTAGE_API_KEY: 'av-456'
			})
		).toThrow('alphavantage can’t be the first market data provider');
	});

	it('refuses an empty provider list', () => {
		expect(() => resolveMarketDataConfig({ ...env, MARKET_DATA_PROVIDERS: [] })).toThrow(
			'Enable at least one market data provider'
		);
	});
});
