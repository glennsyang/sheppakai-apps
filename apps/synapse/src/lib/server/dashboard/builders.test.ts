import { describe, expect, it } from 'vitest';

import type { PlannedWeekView } from '#lib/schemas/family-worship.js';
import type { VisitStatus } from '#lib/utils/visit-status.js';

import {
	buildAgendaCompletionTrend,
	buildCountByDateMap,
	buildDaysSinceLastWorkout,
	buildFamilyWorshipCard,
	buildTaskStats,
	buildTodayAgendaSummary,
	buildTodayMeals,
	buildUpcomingVisits,
	buildVisitHealth,
	sumCountsByDate
} from './builders';

const TODAY = '2026-10-22';

/** Noon Pacific on `date`, so the app-time-zone day is unambiguous. */
const noonPacific = (date: string) => new Date(`${date}T19:00:00Z`);

describe('buildCountByDateMap / sumCountsByDate', () => {
	it('sums the counts for the given dates and treats missing dates as zero', () => {
		const counts = buildCountByDateMap([
			{ date: '2026-10-20', count: 2 },
			{ date: '2026-10-21', count: 3 }
		]);

		expect(sumCountsByDate(counts, ['2026-10-20', '2026-10-21', '2026-10-22'])).toBe(5);
	});
});

describe('buildUpcomingVisits', () => {
	it('groups people by day, dedupes them, and labels today and tomorrow', () => {
		const result = buildUpcomingVisits(
			[
				{ personId: 'p1', personName: 'Zoe', date: TODAY },
				{ personId: 'p2', personName: 'Ann', date: TODAY }
			],
			[
				{ personId: 'p1', personName: 'Zoe', scheduledVisitDate: TODAY },
				{ personId: 'p3', personName: 'Bo', scheduledVisitDate: '2026-10-23' }
			],
			TODAY
		);

		expect(result).toEqual([
			{ dayLabel: 'Today', names: ['Ann', 'Zoe'], isToday: true },
			{ dayLabel: 'Tomorrow', names: ['Bo'], isToday: false }
		]);
	});
});

describe('buildVisitHealth', () => {
	it('buckets people by visit status, counting scheduled as healthy and skipping exempt', () => {
		const member = (status: VisitStatus, name: string) => ({ person: { name }, status });

		const result = buildVisitHealth([
			member('red', 'Ann'),
			member('yellow', 'Bo'),
			member('scheduled', 'Cy'),
			member('none', 'Di'),
			member('exempt', 'Ed')
		]);

		expect(result.counts).toEqual({ critical: 1, overdue: 1, healthy: 1, noVisits: 1, total: 4 });
		expect(result.names).toEqual({
			critical: ['Ann'],
			overdue: ['Bo'],
			healthy: ['Cy'],
			noVisits: ['Di']
		});
	});
});

describe('buildTaskStats', () => {
	it('splits completions into this week and last week and caps the title list at 5', () => {
		const thisWeek = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22'];
		const lastWeek = ['2026-10-12', '2026-10-13'];
		const completions = [
			...Array.from({ length: 6 }, (_, i) => ({
				title: `T${i}`,
				completedAt: noonPacific('2026-10-20')
			})),
			{ title: 'Old', completedAt: noonPacific('2026-10-12') },
			{ title: 'Open', completedAt: null }
		];

		const result = buildTaskStats(
			completions,
			[{ count: 2 }],
			[{ count: 7 }],
			[{ title: 'Urgent' }],
			[{ title: 'Any' }],
			thisWeek,
			lastWeek
		);

		expect(result).toEqual({
			completedThisWeek: 6,
			completedLastWeek: 1,
			completedThisWeekTitles: ['T0', 'T1', 'T2', 'T3', 'T4'],
			openHighPriority: 2,
			openHighPriorityTitles: ['Urgent'],
			openTotal: 7,
			openTotalTitles: ['Any']
		});
	});
});

describe('buildAgendaCompletionTrend', () => {
	it('returns 8 weeks ending with this one, oldest first, as completion percentages', () => {
		const startOfThisWeek = '2026-10-19';
		const trend = buildAgendaCompletionTrend(
			[
				{ date: '2026-10-12', completed: true },
				{ date: '2026-10-13', completed: false },
				{ date: '2026-10-14', completed: true },
				{ date: '2026-10-19', completed: true }
			],
			startOfThisWeek
		);

		expect(trend).toHaveLength(8);
		expect(trend[7].completionPct).toBe(100); // this week: 1 of 1
		expect(trend[6].completionPct).toBe(67); // last week: 2 of 3
		expect(trend.slice(0, 6).every((week) => week.completionPct === 0)).toBe(true);
	});
});

describe('buildTodayAgendaSummary', () => {
	it("summarizes only today's entries in sort order", () => {
		const entry = (id: string, date: string, completed: boolean, sortOrder: number) => ({
			id,
			date,
			completed,
			sortOrder,
			title: id,
			templateGroupId: null
		});

		const summary = buildTodayAgendaSummary(
			[
				entry('b', TODAY, false, 2),
				entry('a', TODAY, true, 1),
				entry('old', '2026-10-21', true, 0)
			],
			TODAY
		);

		expect(summary).toEqual({
			completed: 1,
			total: 2,
			items: [
				{ id: 'a', title: 'a', completed: true },
				{ id: 'b', title: 'b', completed: false }
			]
		});
	});
});

describe('buildDaysSinceLastWorkout', () => {
	it('counts days since the latest workout, or null with none', () => {
		expect(buildDaysSinceLastWorkout([{ date: '2026-10-15' }, { date: '2026-10-20' }], TODAY)).toBe(
			2
		);
		expect(buildDaysSinceLastWorkout([], TODAY)).toBeNull();
	});
});

describe('buildTodayMeals', () => {
	const meal = (timeOfDay: string, description: string, caloriesEstimate: number | null) => ({
		timeOfDay,
		description,
		caloriesEstimate
	});

	it('always lists breakfast, lunch and dinner, marking unlogged ones empty', () => {
		const result = buildTodayMeals([meal('lunch', 'Wrap', 600)], []);
		expect(result.slots).toEqual([
			{ type: 'breakfast', description: null, calories: null },
			{ type: 'lunch', description: 'Wrap', calories: 600 },
			{ type: 'dinner', description: null, calories: null }
		]);
		expect(result.totalCalories).toBe(600);
		expect(result.targetCalories).toBeNull();
	});

	it('adds a snack slot only once a snack is logged', () => {
		const result = buildTodayMeals([meal('snack', 'Apple', 95)], [{ targetCalories: 2000 }]);
		expect(result.slots.map((s) => s.type)).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
		expect(result.targetCalories).toBe(2000);
	});

	it('joins several meals in one slot and sums their calories', () => {
		const result = buildTodayMeals(
			[
				meal('breakfast', 'Oatmeal ', 340),
				meal('breakfast', 'Coffee', null),
				meal('breakfast', 'Banana', 105)
			],
			[]
		);
		expect(result.slots[0]).toEqual({
			type: 'breakfast',
			description: 'Oatmeal, Coffee, Banana',
			calories: 445
		});
		expect(result.totalCalories).toBe(445);
	});

	it('leaves calories empty when no meal in the slot has an estimate', () => {
		const result = buildTodayMeals([meal('dinner', 'Leftovers', null)], []);
		expect(result.slots[2]).toEqual({ type: 'dinner', description: 'Leftovers', calories: null });
		expect(result.totalCalories).toBe(0);
	});
});

describe('buildFamilyWorshipCard', () => {
	const FW_TODAY = '2026-11-24';
	const prayer = { id: 't1', title: 'Prayer' };
	const kindness = { id: 't2', title: 'Kindness' };
	const week = (overrides: Partial<PlannedWeekView> = {}): PlannedWeekView => ({
		weekStart: '2026-11-23',
		date: '2026-11-25',
		rescheduled: false,
		isCurrent: true,
		isPast: false,
		plannedTopic: null,
		session: null,
		skip: null,
		suggestion: null,
		...overrides
	});

	it("shows the week's planned topic and its day", () => {
		expect(buildFamilyWorshipCard(week({ plannedTopic: prayer }), FW_TODAY)).toEqual({
			state: 'planned',
			topic: prayer,
			dayLabel: 'Tomorrow',
			rescheduled: false,
			skipReason: null,
			logDefaults: { date: FW_TODAY, topicId: 't1' },
			overdue: null
		});
	});

	it('marks this week as overdue, with the missed date and a log for that day', () => {
		const missed = week({ date: '2026-11-23', plannedTopic: prayer });
		expect(buildFamilyWorshipCard(missed, FW_TODAY, missed).overdue).toEqual({
			missedDate: '2026-11-23',
			isThisWeek: true,
			logDefaults: { date: '2026-11-23', topicId: 't1' }
		});
	});

	it("marks last week as overdue on a Monday without changing this week's card", () => {
		const monday = '2026-11-30';
		const lastWeek = week({ date: '2026-11-29', suggestion: kindness });
		const card = buildFamilyWorshipCard(
			week({ weekStart: monday, date: '2026-12-02', plannedTopic: prayer }),
			monday,
			lastWeek
		);
		expect(card).toMatchObject({
			state: 'planned',
			logDefaults: { date: monday, topicId: 't1' },
			overdue: {
				missedDate: '2026-11-29',
				isThisWeek: false,
				logDefaults: { date: '2026-11-29', topicId: 't2' }
			}
		});
	});

	it('falls back to the suggestion, and to nothing', () => {
		expect(buildFamilyWorshipCard(week({ suggestion: kindness }), FW_TODAY)).toMatchObject({
			state: 'suggested',
			topic: kindness,
			logDefaults: { topicId: 't2' }
		});
		expect(buildFamilyWorshipCard(week(), FW_TODAY)).toMatchObject({
			state: 'empty',
			topic: null,
			logDefaults: { topicId: null }
		});
	});

	it('shows a logged week as done, with the topic actually covered and its day', () => {
		const card = buildFamilyWorshipCard(
			week({
				plannedTopic: kindness,
				session: { id: 's1', date: FW_TODAY, topicId: 't2', topicTitle: 'Kindness', note: null }
			}),
			FW_TODAY
		);
		expect(card).toMatchObject({ state: 'done', topic: kindness, dayLabel: 'Today' });
	});

	it('shows a Skipped Week with its reason', () => {
		expect(buildFamilyWorshipCard(week({ skip: { reason: 'Assembly' } }), FW_TODAY)).toMatchObject({
			state: 'skipped',
			topic: null,
			skipReason: 'Assembly'
		});
	});

	it("shows a Rescheduled Week's Scheduled Day and marks it as rescheduled", () => {
		expect(
			buildFamilyWorshipCard(
				week({ date: '2026-11-27', rescheduled: true, plannedTopic: prayer }),
				FW_TODAY
			)
		).toMatchObject({ state: 'planned', dayLabel: 'Fri, Nov 27', rescheduled: true });
	});

	it("doesn't mark a done week as rescheduled: it shows the session's day", () => {
		const card = buildFamilyWorshipCard(
			week({
				date: '2026-11-27',
				rescheduled: true,
				session: { id: 's1', date: FW_TODAY, topicId: 't1', topicTitle: 'Prayer', note: null }
			}),
			FW_TODAY
		);
		expect(card).toMatchObject({ dayLabel: 'Today', rescheduled: false });
	});

	it('labels a later day by its date', () => {
		expect(buildFamilyWorshipCard(week({ date: '2026-11-28' }), FW_TODAY).dayLabel).toBe(
			'Sat, Nov 28'
		);
	});
});
