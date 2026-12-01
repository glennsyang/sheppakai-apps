// The limit and date-range rules are tested once in @sheppakai/shared/api-query; this checks each
// list endpoint's query schema actually applies them.
import { describe, expect, it } from 'vitest';

import { apiSessionListQuerySchema } from './family-worship';
import { apiJournalListQuerySchema } from './journal';
import { apiMealListQuerySchema } from './meals';
import { apiMeditationListQuerySchema } from './meditation';
import { apiMoodListQuerySchema } from './mood';
import { apiTaskListQuerySchema } from './tasks';
import { apiVisitListQuerySchema } from './visits';
import { apiWeighInListQuerySchema } from './weigh-ins';
import { apiWorkoutListQuerySchema } from './workouts';

describe('list query schemas', () => {
	it.each([
		['family-worship sessions', apiSessionListQuerySchema],
		['journal', apiJournalListQuerySchema],
		['meals', apiMealListQuerySchema],
		['meditation', apiMeditationListQuerySchema],
		['tasks', apiTaskListQuerySchema],
		['visits', apiVisitListQuerySchema],
		['weigh-ins', apiWeighInListQuerySchema],
		['workouts', apiWorkoutListQuerySchema]
	])('%s pages with the shared limit', (_name, schema) => {
		expect(schema.parse({})).toMatchObject({ limit: 50 });
		expect(schema.safeParse({ limit: '201' }).success).toBe(false);
	});

	it.each([
		['journal', apiJournalListQuerySchema],
		['meals', apiMealListQuerySchema],
		['meditation', apiMeditationListQuerySchema],
		['mood', apiMoodListQuerySchema],
		['weigh-ins', apiWeighInListQuerySchema],
		['workouts', apiWorkoutListQuerySchema]
	])('%s refuses a one-sided date range', (_name, schema) => {
		expect(schema.safeParse({ startDate: '2026-08-01', endDate: '2026-08-31' }).success).toBe(true);
		expect(schema.safeParse({ startDate: '2026-08-01' }).success).toBe(false);
	});
});
