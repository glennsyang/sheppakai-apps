import { describe, expect, it } from 'vitest';

import { summarizeMood } from './mood';

type Input = Parameters<typeof summarizeMood>[0];
type MoodLog = Input['moodEntries'][number];

const STAMP = new Date('2026-11-24T20:00:00Z');

function log(date: string, mood: MoodLog['mood'], customMood: string | null = null): MoodLog {
	return {
		id: date,
		userId: 'user-1',
		date,
		mood,
		customMood,
		notes: null,
		createdAt: STAMP,
		updatedAt: STAMP
	};
}

function summarize(moodEntries: MoodLog[], overrides: Partial<Input> = {}) {
	return summarizeMood({
		selectedPeriod: 'week',
		rangeLabel: 'This week',
		moodEntries,
		calendarEntries: [],
		moodRangeDates: moodEntries.map((entry) => entry.date),
		todayLog: null,
		...overrides
	});
}

describe('summarizeMood', () => {
	it('has no average, streak or most frequent mood without entries', () => {
		const result = summarize([]);

		expect(result.summary).toEqual({
			loggedDays: 0,
			totalDays: 0,
			coveragePercentage: 0,
			currentStreak: 0,
			mostFrequentMood: null,
			averageScore: null
		});
		expect(result.trendPoints).toEqual([]);
		expect(result.rollingAvgPoints).toEqual([]);
		expect(result.distribution).toEqual([]);
		expect(result.todayLog).toBeNull();
		expect(result.weekdayAvg.map(({ avgScore, count }) => [avgScore, count])).toEqual(
			Array.from({ length: 7 }, () => [null, 0])
		);
	});

	it('averages scores to one decimal', () => {
		// 1 + 1 + 8 = 10 over three days.
		const { summary } = summarize([
			log('2026-11-16', 'sad'),
			log('2026-11-17', 'sad'),
			log('2026-11-18', 'happy')
		]);
		expect(summary.averageScore).toBe(3.3);
	});

	it('rolls the average over seven calendar days, counting only logged ones', () => {
		const { rollingAvgPoints } = summarize([
			log('2026-11-01', 'sad'),
			log('2026-11-02', 'happy'),
			log('2026-11-07', 'calm'),
			log('2026-11-08', 'calm'),
			log('2026-11-30', 'anxious')
		]);

		expect(rollingAvgPoints).toEqual([
			{ date: '2026-11-01', rollingAvg: 1 },
			{ date: '2026-11-02', rollingAvg: 4.5 },
			{ date: '2026-11-07', rollingAvg: 4.7 },
			{ date: '2026-11-08', rollingAvg: 6 },
			{ date: '2026-11-30', rollingAvg: 2 }
		]);
	});

	it('groups moods by label, most frequent first, telling custom moods apart', () => {
		const { distribution, summary, trendPoints } = summarize([
			log('2026-11-16', 'custom', 'Hopeful'),
			log('2026-11-17', 'calm'),
			log('2026-11-18', 'calm'),
			log('2026-11-19', 'custom', 'Restless')
		]);

		expect(distribution.map(({ mood, count, percentage }) => [mood, count, percentage])).toEqual([
			['Calm', 2, 50],
			['Hopeful', 1, 25],
			['Restless', 1, 25]
		]);
		expect(summary.mostFrequentMood).toBe('Calm');
		expect(trendPoints[0]).toMatchObject({ resolvedMood: 'Hopeful', isCustom: true });
		expect(trendPoints[1]).toMatchObject({ resolvedMood: 'Calm', isCustom: false });
	});

	it('averages each weekday, Monday first', () => {
		// 2026-11-16 and 2026-11-23 are Mondays, 2026-11-22 a Sunday.
		const { weekdayAvg } = summarize([
			log('2026-11-16', 'sad'),
			log('2026-11-22', 'calm'),
			log('2026-11-23', 'happy')
		]);

		expect(weekdayAvg[0]).toEqual({ day: 'Mon', avgScore: 4.5, count: 2 });
		expect(weekdayAvg[1]).toEqual({ day: 'Tue', avgScore: null, count: 0 });
		expect(weekdayAvg[6]).toEqual({ day: 'Sun', avgScore: 5, count: 1 });
	});

	it('counts the streak back from the last day of the range, up to the first gap', () => {
		const moodRangeDates = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19'];
		const streak = (...dates: string[]) =>
			summarize(
				dates.map((date) => log(date, 'calm')),
				{ moodRangeDates }
			).summary;

		expect(streak('2026-11-16', '2026-11-18', '2026-11-19')).toMatchObject({
			currentStreak: 2,
			loggedDays: 3,
			totalDays: 4,
			coveragePercentage: 75
		});
		expect(streak('2026-11-16', '2026-11-17', '2026-11-18').currentStreak).toBe(0);
		expect(streak(...moodRangeDates).currentStreak).toBe(4);
	});

	it('keeps calendar entries and the log for today out of the summary', () => {
		const result = summarize([], {
			calendarEntries: [log('2026-11-02', 'happy')],
			todayLog: { ...log('2026-11-24', 'custom', 'Hopeful'), notes: 'Good day' }
		});

		expect(result.calendarLogs).toMatchObject([
			{ date: '2026-11-02', score: 8, resolvedMood: 'Happy' }
		]);
		expect(result.todayLog).toEqual({
			date: '2026-11-24',
			mood: 'custom',
			resolvedMood: 'Hopeful',
			notes: 'Good day'
		});
		expect(result.summary.loggedDays).toBe(0);
	});
});
