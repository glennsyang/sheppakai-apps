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

describe('invest env variables', () => {
	it('defaults the market data provider to fake', () => {
		expect(valueOf('MARKET_DATA_PROVIDER', undefined)).toBe('fake');
	});

	it('rejects an unknown market data provider', () => {
		expect(validate('MARKET_DATA_PROVIDER', 'yahoo').issues).toBeDefined();
	});

	it('defaults the daily call limit to 20 and tracked securities to 6', () => {
		expect(valueOf('MARKET_DATA_DAILY_CALL_LIMIT', undefined)).toBe(20);
		expect(valueOf('MAX_TRACKED_SECURITIES', undefined)).toBe(6);
	});

	it('reads the limits as whole numbers', () => {
		expect(valueOf('MARKET_DATA_DAILY_CALL_LIMIT', '100')).toBe(100);
		expect(validate('MAX_TRACKED_SECURITIES', 'six').issues).toBeDefined();
		expect(validate('MAX_TRACKED_SECURITIES', '0').issues).toBeDefined();
		expect(validate('MARKET_DATA_DAILY_CALL_LIMIT', '2.5').issues).toBeDefined();
	});

	it('treats an empty EODHD_API_KEY as unset', () => {
		expect(valueOf('EODHD_API_KEY', '')).toBeUndefined();
		expect(valueOf('EODHD_API_KEY', 'key-123')).toBe('key-123');
	});

	it('leaves Push Notifications off until the VAPID keys are set', () => {
		expect(valueOf('VAPID_PUBLIC_KEY', undefined)).toBeUndefined();
		expect(valueOf('VAPID_PRIVATE_KEY', undefined)).toBeUndefined();
	});
});
