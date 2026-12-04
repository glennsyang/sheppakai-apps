import { describe, expect, it } from 'vitest';

import { pointsForRange, rangeStart } from './value-chart';

describe('rangeStart', () => {
	it('goes back whole calendar months from today', () => {
		expect(rangeStart('1M', '2026-12-02')).toBe('2026-11-02');
		expect(rangeStart('3M', '2026-12-02')).toBe('2026-09-02');
		expect(rangeStart('6M', '2026-12-02')).toBe('2026-06-02');
		expect(rangeStart('1Y', '2026-12-02')).toBe('2025-12-02');
		expect(rangeStart('5Y', '2026-12-02')).toBe('2021-12-02');
	});

	it('clamps to the end of a shorter month', () => {
		expect(rangeStart('1M', '2026-03-31')).toBe('2026-02-28');
		expect(rangeStart('1Y', '2028-02-29')).toBe('2027-02-28');
		expect(rangeStart('3M', '2026-05-31')).toBe('2026-02-28');
	});

	it('starts YTD on January 1 of the current year', () => {
		expect(rangeStart('YTD', '2026-12-02')).toBe('2026-01-01');
	});

	it('has no start of its own for All', () => {
		expect(rangeStart('All', '2026-12-02')).toBeUndefined();
	});
});

describe('pointsForRange', () => {
	const point = (date: string) => ({ date, value: 1, cost: 1 });
	const history = {
		daily: ['2025-12-02', '2026-01-02', '2026-06-02', '2026-11-30', '2026-12-02'].map(point),
		weekly: ['2019-05-03', '2022-06-03', '2025-12-05', '2026-12-02'].map(point),
		earlierHistoryNotCharted: false
	};
	const dates = (range: Parameters<typeof pointsForRange>[1]) =>
		pointsForRange(history, range, '2026-12-02').map((p) => p.date);

	it('shows the daily points from the range start for ranges up to a year', () => {
		expect(dates('1M')).toEqual(['2026-11-30', '2026-12-02']);
		expect(dates('6M')).toEqual(['2026-06-02', '2026-11-30', '2026-12-02']);
		expect(dates('YTD')).toEqual(['2026-01-02', '2026-06-02', '2026-11-30', '2026-12-02']);
		expect(dates('1Y')).toEqual(history.daily.map((p) => p.date));
	});

	it('shows the weekly points for 5Y and All', () => {
		expect(dates('5Y')).toEqual(['2022-06-03', '2025-12-05', '2026-12-02']);
		expect(dates('All')).toEqual(history.weekly.map((p) => p.date));
	});
});
