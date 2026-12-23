import { describe, expect, it } from 'vitest';

import { apiExpenseListQuerySchema } from './expenses';
import { apiIncomeListQuerySchema } from './income';

describe('list query schemas', () => {
	it.each([
		['expenses', apiExpenseListQuerySchema],
		['income', apiIncomeListQuerySchema]
	])('%s applies the shared limit and refuses a one-sided date range', (_name, schema) => {
		expect(schema.parse({})).toMatchObject({ limit: 50 });
		expect(schema.safeParse({ limit: '201' }).success).toBe(false);
		expect(schema.safeParse({ startDate: '2026-08-01', endDate: '2026-08-31' }).success).toBe(true);
		expect(schema.safeParse({ startDate: '2026-08-01' }).success).toBe(false);
	});
});
