import { describe, expect, it } from 'vitest';

import { apiCreateWeighInSchema } from './weigh-ins';

describe('apiCreateWeighInSchema', () => {
	it('accepts a weigh-in with a time', () => {
		expect(
			apiCreateWeighInSchema.safeParse({ date: '2026-12-01', time: '07:30', weightLbs: 182 })
				.success
		).toBe(true);
	});

	it('accepts a weigh-in with no time or a null time', () => {
		expect(apiCreateWeighInSchema.safeParse({ date: '2026-12-01', weightLbs: 182 }).success).toBe(
			true
		);
		expect(
			apiCreateWeighInSchema.safeParse({ date: '2026-12-01', time: null, weightLbs: 182 }).success
		).toBe(true);
	});

	it('rejects an invalid date format', () => {
		expect(apiCreateWeighInSchema.safeParse({ date: '12/01/2026', weightLbs: 182 }).success).toBe(
			false
		);
	});

	it('rejects an invalid time format', () => {
		expect(
			apiCreateWeighInSchema.safeParse({ date: '2026-12-01', time: '7am', weightLbs: 182 }).success
		).toBe(false);
	});

	it('rejects a zero or negative weight', () => {
		expect(apiCreateWeighInSchema.safeParse({ date: '2026-12-01', weightLbs: 0 }).success).toBe(
			false
		);
		expect(apiCreateWeighInSchema.safeParse({ date: '2026-12-01', weightLbs: -5 }).success).toBe(
			false
		);
	});

	it('rejects a missing weight', () => {
		expect(apiCreateWeighInSchema.safeParse({ date: '2026-12-01' }).success).toBe(false);
	});
});
