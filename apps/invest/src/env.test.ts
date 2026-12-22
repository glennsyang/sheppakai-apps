import { describe, expect, it } from 'vitest';

import { variables } from './env';

type Name = keyof typeof variables;

/** Runs one variable's validator the way SvelteKit does at startup. */
function validate(name: Name, value: string | undefined) {
	const result = variables[name].schema['~standard'].validate(value);
	if (result instanceof Promise) throw new Error('async validator');
	return result;
}

function valueOf(name: Name, value: string | undefined) {
	const result = validate(name, value);
	if (result.issues) throw new Error(`${name} rejected ${value}`);
	return result.value;
}

// MARKET_DATA_PROVIDERS, the daily call limits and MAX_TRACKED_SECURITIES are the App settings'
// defaults: these check the env values; `#lib/server/app-settings.test.ts` checks a saved value
// overriding them.
describe('invest env variables', () => {
	it('defaults the market data providers to fake only', () => {
		expect(valueOf('MARKET_DATA_PROVIDERS', undefined)).toEqual(['fake']);
		expect(valueOf('MARKET_DATA_PROVIDERS', '')).toEqual(['fake']);
	});

	it('reads the market data providers as an ordered, comma-separated list', () => {
		expect(valueOf('MARKET_DATA_PROVIDERS', 'eodhd, fake')).toEqual(['eodhd', 'fake']);
	});

	it('rejects an unknown or repeated market data provider', () => {
		expect(validate('MARKET_DATA_PROVIDERS', 'eodhd,yahoo').issues).toBeDefined();
		expect(validate('MARKET_DATA_PROVIDERS', 'eodhd,eodhd').issues).toBeDefined();
	});

	it('defaults the daily call limits to EODHD 20 and Alpha Vantage 25, tracked securities to 15', () => {
		expect(valueOf('EODHD_DAILY_CALL_LIMIT', undefined)).toBe(20);
		expect(valueOf('ALPHA_VANTAGE_DAILY_CALL_LIMIT', undefined)).toBe(25);
		expect(valueOf('MAX_TRACKED_SECURITIES', undefined)).toBe(15);
	});

	it('reads the limits as whole numbers', () => {
		expect(valueOf('EODHD_DAILY_CALL_LIMIT', '100')).toBe(100);
		expect(validate('MAX_TRACKED_SECURITIES', 'six').issues).toBeDefined();
		expect(validate('MAX_TRACKED_SECURITIES', '0').issues).toBeDefined();
		expect(validate('EODHD_DAILY_CALL_LIMIT', '2.5').issues).toBeDefined();
		expect(valueOf('ALPHA_VANTAGE_DAILY_CALL_LIMIT', '75')).toBe(75);
		expect(validate('ALPHA_VANTAGE_DAILY_CALL_LIMIT', '0').issues).toBeDefined();
	});

	it('treats an empty API key as unset', () => {
		expect(valueOf('EODHD_API_KEY', '')).toBeUndefined();
		expect(valueOf('EODHD_API_KEY', 'key-123')).toBe('key-123');
		expect(valueOf('ALPHA_VANTAGE_API_KEY', '')).toBeUndefined();
		expect(valueOf('ALPHA_VANTAGE_API_KEY', 'av-456')).toBe('av-456');
		expect(valueOf('ANTHROPIC_API_KEY', '')).toBeUndefined();
		expect(valueOf('ANTHROPIC_API_KEY', 'sk-789')).toBe('sk-789');
	});

	it('accepts alphavantage as a market data provider', () => {
		expect(valueOf('MARKET_DATA_PROVIDERS', 'eodhd,alphavantage')).toEqual([
			'eodhd',
			'alphavantage'
		]);
	});

	it('defaults the AI analysis provider to the fake, and accepts only known ones', () => {
		expect(valueOf('AI_ANALYSIS_PROVIDER', undefined)).toBe('fake');
		expect(valueOf('AI_ANALYSIS_PROVIDER', '')).toBe('fake');
		expect(valueOf('AI_ANALYSIS_PROVIDER', 'off')).toBe('off');
		expect(valueOf('AI_ANALYSIS_PROVIDER', 'claude')).toBe('claude');
		expect(validate('AI_ANALYSIS_PROVIDER', 'gemini').issues).toBeDefined();
	});

	it('leaves Push Notifications off until the VAPID keys are set', () => {
		expect(valueOf('VAPID_PUBLIC_KEY', undefined)).toBeUndefined();
		expect(valueOf('VAPID_PRIVATE_KEY', undefined)).toBeUndefined();
	});
});
