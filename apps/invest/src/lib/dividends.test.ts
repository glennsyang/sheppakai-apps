import { describe, expect, it } from 'vitest';

import { summarizeDividends } from './dividends';

describe('summarizeDividends', () => {
	it('buckets the last 6 months by month, oldest first, across a year boundary', () => {
		const summary = summarizeDividends(
			[
				{ date: '2024-08-31', cad: '100' }, // before the window
				{ date: '2024-09-01', cad: '1.5' },
				{ date: '2024-12-15', cad: '10' },
				{ date: '2024-12-31', cad: '2.25' },
				{ date: '2025-01-01', cad: '3' },
				{ date: '2025-02-14', cad: '4.1' }
			],
			'2025-02-14'
		);

		expect(summary.months).toEqual([
			{ month: '2024-09', cad: '1.5' },
			{ month: '2024-10', cad: '0' },
			{ month: '2024-11', cad: '0' },
			{ month: '2024-12', cad: '12.25' },
			{ month: '2025-01', cad: '3' },
			{ month: '2025-02', cad: '4.1' }
		]);
	});

	it('totals this calendar year and the last 12 months, this month included', () => {
		const summary = summarizeDividends(
			[
				{ date: '2024-02-29', cad: '1000' }, // 13th month back
				{ date: '2024-03-01', cad: '20' },
				{ date: '2024-12-31', cad: '5' },
				{ date: '2025-01-01', cad: '3' },
				{ date: '2025-02-14', cad: '4' }
			],
			'2025-02-14'
		);

		expect(summary.thisYear).toBe('7');
		expect(summary.last12Months).toBe('32');
	});

	it('is all zeros with no dividends', () => {
		expect(summarizeDividends([], '2025-07-01')).toEqual({
			months: [
				{ month: '2025-02', cad: '0' },
				{ month: '2025-03', cad: '0' },
				{ month: '2025-04', cad: '0' },
				{ month: '2025-05', cad: '0' },
				{ month: '2025-06', cad: '0' },
				{ month: '2025-07', cad: '0' }
			],
			thisYear: '0',
			last12Months: '0'
		});
	});
});
