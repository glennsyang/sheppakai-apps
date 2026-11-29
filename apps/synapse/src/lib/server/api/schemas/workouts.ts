import { apiDate, apiListLimit, withPairedDateRange } from '@sheppakai/shared/api-query';
import { z } from 'zod';

import { MAX_WORKOUT_EXERCISES } from '#lib/schemas/fitness.js';

const timeString = z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format (use HH:MM)');

const WorkoutTypeEnum = z.enum(['strength', 'cardio', 'hiit', 'walk', 'stretch', 'other']);

const apiWorkoutExerciseSchema = z.object({
	exerciseName: z.string().min(1, 'Exercise name is required').max(100),
	sets: z.number().int().positive().nullable().optional(),
	reps: z.number().int().positive().nullable().optional(),
	weightLbs: z.number().int().positive().nullable().optional()
});

export const apiCreateWorkoutSchema = z.object({
	date: apiDate,
	time: timeString.optional(),
	type: WorkoutTypeEnum,
	durationMinutes: z.number().int().positive().optional(),
	steps: z.number().int().positive().optional(),
	notes: z.string().optional(),
	exercises: z.array(apiWorkoutExerciseSchema).max(MAX_WORKOUT_EXERCISES).optional()
});

export const apiUpdateWorkoutSchema = z.object({
	date: apiDate.optional(),
	time: timeString.nullable().optional(),
	type: WorkoutTypeEnum.optional(),
	durationMinutes: z.number().int().positive().nullable().optional(),
	steps: z.number().int().positive().nullable().optional(),
	notes: z.string().nullable().optional(),
	exercises: z.array(apiWorkoutExerciseSchema).max(MAX_WORKOUT_EXERCISES).optional()
});

export const apiWorkoutListQuerySchema = withPairedDateRange(
	z.object({
		startDate: apiDate.optional(),
		endDate: apiDate.optional(),
		type: WorkoutTypeEnum.optional(),
		limit: apiListLimit
	})
);

export type ApiCreateWorkoutInput = z.infer<typeof apiCreateWorkoutSchema>;
export type ApiUpdateWorkoutInput = z.infer<typeof apiUpdateWorkoutSchema>;
