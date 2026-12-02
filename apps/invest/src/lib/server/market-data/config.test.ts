import { describe, expect, it } from 'vitest';

import { resolveMarketDataConfig } from './config';

describe('resolveMarketDataConfig', () => {
	it('refuses the eodhd provider without an API key', () => {
		expect(() =>
			resolveMarketDataConfig({ MARKET_DATA_PROVIDER: 'eodhd', EODHD_API_KEY: undefined })
		).toThrow('EODHD_API_KEY is required when MARKET_DATA_PROVIDER=eodhd');
	});

	it('uses the key for the eodhd provider', () => {
		expect(
			resolveMarketDataConfig({ MARKET_DATA_PROVIDER: 'eodhd', EODHD_API_KEY: 'key-123' })
		).toEqual({ provider: 'eodhd', apiKey: 'key-123' });
	});

	it('runs the fake provider with no key', () => {
		expect(
			resolveMarketDataConfig({ MARKET_DATA_PROVIDER: 'fake', EODHD_API_KEY: undefined })
		).toEqual({ provider: 'fake' });
	});
});
