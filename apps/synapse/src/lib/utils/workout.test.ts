import { describe, expect, it } from 'vitest';

import {
	getWorkoutBadgeClass,
	getWorkoutChartColor,
	getWorkoutEmoji,
	getWorkoutLabel
} from './workout';

describe('getWorkoutLabel', () => {
	it('returns the correct label for each workout type', () => {
		expect(getWorkoutLabel('strength')).toBe('Strength');
		expect(getWorkoutLabel('cardio')).toBe('Cardio');
		expect(getWorkoutLabel('hiit')).toBe('HIIT');
		expect(getWorkoutLabel('walk')).toBe('Walk');
		expect(getWorkoutLabel('stretch')).toBe('Stretch');
		expect(getWorkoutLabel('other')).toBe('Other');
	});

	it('returns the Other fallback for unknown types', () => {
		expect(getWorkoutLabel('unknown')).toBe('Other');
		expect(getWorkoutLabel('')).toBe('Other');
	});
});

describe('getWorkoutBadgeClass', () => {
	it('returns badge class for each known workout type', () => {
		expect(getWorkoutBadgeClass('strength')).toContain('pen-tasks');
		expect(getWorkoutBadgeClass('cardio')).toContain('pen-journal');
		expect(getWorkoutBadgeClass('hiit')).toContain('destructive');
		expect(getWorkoutBadgeClass('walk')).toContain('pen-fitness');
		expect(getWorkoutBadgeClass('stretch')).toContain('pen-mind');
		expect(getWorkoutBadgeClass('other')).toContain('bg-muted');
	});

	it('falls back to gray badge for unknown types', () => {
		expect(getWorkoutBadgeClass('yoga')).toContain('bg-muted');
	});
});

describe('getWorkoutChartColor', () => {
	it('returns CSS variable chart colors for known types', () => {
		expect(getWorkoutChartColor('strength')).toBe('var(--chart-1)');
		expect(getWorkoutChartColor('cardio')).toBe('var(--chart-2)');
		expect(getWorkoutChartColor('hiit')).toBe('var(--chart-5)');
		expect(getWorkoutChartColor('walk')).toBe('var(--chart-4)');
	});

	it('falls back to chart-3 for unknown types', () => {
		expect(getWorkoutChartColor('unknown')).toBe('var(--chart-3)');
	});
});

describe('getWorkoutEmoji', () => {
	it('returns the correct emoji for each workout type', () => {
		expect(getWorkoutEmoji('strength')).toBe('💪');
		expect(getWorkoutEmoji('cardio')).toBe('🏃');
		expect(getWorkoutEmoji('hiit')).toBe('🔥');
		expect(getWorkoutEmoji('walk')).toBe('🚶');
		expect(getWorkoutEmoji('stretch')).toBe('🤸');
		expect(getWorkoutEmoji('other')).toBe('🏋️');
	});

	it('falls back to the weightlifter emoji for unknown types', () => {
		expect(getWorkoutEmoji('dancing')).toBe('🏋️');
	});
});
