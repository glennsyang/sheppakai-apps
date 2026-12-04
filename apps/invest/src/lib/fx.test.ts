import { describe, expect, it } from 'vitest';

import { createFxPrefill, fxRateOn } from './fx';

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

describe('createFxPrefill', () => {
	const prefill = () => createFxPrefill(() => rates);

	it('fills an empty field with the rate on or before the date for a USD security', () => {
		expect(prefill().next('', 'USD', '2026-11-29')).toBe('1.403500');
	});

	it('follows the date while the field still holds its own pre-fill', () => {
		const fx = prefill();
		const first = fx.next('', 'USD', '2026-11-27');

		expect(fx.next(first, 'USD', '2026-12-02')).toBe('1.395000');
	});

	it('never overwrites a rate the user typed, or an edited transaction’s stored rate', () => {
		const fx = prefill();
		fx.next('', 'USD', '2026-11-27');

		expect(fx.next('1.3901', 'USD', '2026-12-02')).toBe('1.3901');
		expect(prefill().next('1.3650', 'USD', '2026-12-02')).toBe('1.3650');
	});

	it('is 1 for a CAD security, replaced by the USD rate on switching back', () => {
		const fx = prefill();

		expect(fx.next('1.3901', 'CAD', '2026-11-30')).toBe('1');
		expect(fx.next('1', 'USD', '2026-11-30')).toBe('1.398800');
	});

	it('clears its own pre-fill when the date has no rate', () => {
		const fx = prefill();
		const first = fx.next('', 'USD', '2026-11-27');

		expect(fx.next(first, 'USD', '2026-11-01')).toBe('');
	});

	it('leaves the field alone with no security chosen', () => {
		expect(prefill().next('1.3901', undefined, '2026-11-30')).toBe('1.3901');
	});

	it('after reset, treats the last pre-fill as a stored rate', () => {
		const fx = prefill();
		const first = fx.next('', 'USD', '2026-11-27');
		fx.reset();

		expect(fx.next(first, 'USD', '2026-12-02')).toBe(first);
	});
});
