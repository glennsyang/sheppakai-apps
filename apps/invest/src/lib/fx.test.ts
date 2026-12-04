import { describe, expect, it } from 'vitest';

import { fxRateOn } from './fx';

// USD/CAD as EODHD stores it: weekdays only, with a gap for a holiday.
const rates = [
	{ date: '2026-11-26', rate: '1.401200' },
	{ date: '2026-11-27', rate: '1.403500' },
	{ date: '2026-11-30', rate: '1.398800' },
	{ date: '2026-12-02', rate: '1.395000' }
];

describe('fxRateOn', () => {
	it('uses the rate stored for the date', () => {
		expect(fxRateOn(rates, '2026-11-30')).toBe('1.398800');
	});

	it('uses Friday’s rate on a weekend', () => {
		expect(fxRateOn(rates, '2026-11-28')).toBe('1.403500');
		expect(fxRateOn(rates, '2026-11-29')).toBe('1.403500');
	});

	it('uses the latest rate before a day with none', () => {
		expect(fxRateOn(rates, '2026-12-01')).toBe('1.398800');
	});

	it('uses the newest rate for a date after the last stored one', () => {
		expect(fxRateOn(rates, '2026-12-25')).toBe('1.395000');
	});

	it('has no rate before the first stored one, or with none stored', () => {
		expect(fxRateOn(rates, '2026-11-25')).toBeUndefined();
		expect(fxRateOn([], '2026-11-30')).toBeUndefined();
	});
});
