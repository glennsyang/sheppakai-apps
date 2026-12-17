import { describe, expect, it } from 'vitest';

import type { ChartData } from '#lib/types.js';

import { budgetVsSpentStats, toBudgetVsSpentSeries } from './budgetVsSpent';

describe('toBudgetVsSpentSeries', () => {
	it('charts Total Spent against Total Budgeted for each month', () => {
		const series = toBudgetVsSpentSeries(
			[
				{ monthKey: '2025-12', out: 2100, budgeted: 2000 },
				{ monthKey: '2026-01', out: 1800, budgeted: 2200 }
			],
			'2026-06'
		);

		expect(series).toEqual([
			{ date: new Date('2025-12-01T00:00:00Z'), actual: 2100, planned: 2000 },
			{ date: new Date('2026-01-01T00:00:00Z'), actual: 1800, planned: 2200 }
		]);
	});

	it('ends the spent line at the current month', () => {
		const series = toBudgetVsSpentSeries(
			[
				{ monthKey: '2026-11', out: 1500, budgeted: 2000 },
				{ monthKey: '2026-12', out: 400, budgeted: 2000 },
				{ monthKey: '2027-01', out: 0, budgeted: 2100 }
			],
			'2026-12'
		);

		expect(series.map((p) => p.actual)).toEqual([1500, 400, null]);
		expect(series.map((p) => p.planned)).toEqual([2000, 2000, 2100]);
	});

	it('plans $0 for a month with no Total Budgeted', () => {
		const series = toBudgetVsSpentSeries([{ monthKey: '2026-03', out: 50 }], '2026-06');

		expect(series[0].planned).toBe(0);
	});
});

function point(monthKey: string, actual: number | null, planned: number): ChartData {
	const [year, month] = monthKey.split('-').map(Number);
	return { date: new Date(Date.UTC(year, month - 1, 1)), actual, planned };
}

describe('budgetVsSpentStats', () => {
	it('compares the last two finished months, not the current one', () => {
		const stats = budgetVsSpentStats(
			[point('2026-10', 2000, 2000), point('2026-11', 2500, 2000), point('2026-12', 300, 2000)],
			'2026-12',
			'latestBudget'
		);

		expect(stats.trend).toEqual({
			percent: 25,
			direction: 'up',
			month: new Date('2026-11-01T00:00:00Z'),
			previousMonth: new Date('2026-10-01T00:00:00Z')
		});
	});

	it('counts December of a finished year in the trend and average', () => {
		const stats = budgetVsSpentStats(
			[point('2025-11', 2000, 2400), point('2025-12', 1500, 2400)],
			'2026-12',
			'averageBudget'
		);

		expect(stats.trend).toMatchObject({ percent: 25, direction: 'down' });
		expect(stats.averageSpent).toBe(1750);
	});

	it('has no trend without two finished months, or after a month with no spending', () => {
		expect(
			budgetVsSpentStats(
				[point('2026-11', 900, 1000), point('2026-12', 100, 1000)],
				'2026-12',
				'latestBudget'
			).trend
		).toBeNull();
		expect(
			budgetVsSpentStats(
				[point('2026-10', 0, 1000), point('2026-11', 900, 1000)],
				'2026-12',
				'latestBudget'
			).trend
		).toBeNull();
	});

	it('averages only finished months that had spending', () => {
		const stats = budgetVsSpentStats(
			[
				point('2026-09', 0, 500),
				point('2026-10', 1000, 1200),
				point('2026-11', 2000, 1400),
				point('2026-12', 50, 9999),
				point('2027-01', null, 9999)
			],
			'2026-12',
			'averageBudget'
		);

		expect(stats.averageSpent).toBe(1500);
		// Average Total Budgeted over the same two months is 1300, so the average is over budget
		expect(stats.averageTone).toBe('over');
	});

	it("rates the average against the latest month's budget on the Budget page", () => {
		const series = [
			point('2026-10', 1000, 900),
			point('2026-11', 1000, 900),
			point('2026-12', 0, 1200)
		];

		expect(budgetVsSpentStats(series, '2026-12', 'latestBudget').averageTone).toBe('under');
		expect(budgetVsSpentStats(series, '2026-12', 'averageBudget').averageTone).toBe('over');
	});

	it('has no average or tone without a finished month of spending', () => {
		const stats = budgetVsSpentStats([point('2026-12', 300, 1000)], '2026-12', 'latestBudget');

		expect(stats.averageSpent).toBeNull();
		expect(stats.averageTone).toBe('neutral');
	});

	it('is neutral when there is nothing budgeted to compare with', () => {
		const stats = budgetVsSpentStats(
			[point('2026-10', 400, 0), point('2026-11', 600, 0)],
			'2026-12',
			'averageBudget'
		);

		expect(stats.averageSpent).toBe(500);
		expect(stats.averageTone).toBe('neutral');
	});
});
