import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { apiDate, apiListLimit, withPairedDateRange } from './api-query';

describe('apiDate', () => {
	it('accepts YYYY-MM-DD', () => {
		expect(apiDate.safeParse('2026-11-29').success).toBe(true);
	});

	it.each(['11-29-2026', '2026-1-5', 'today', ''])('rejects %j', (value) => {
		expect(apiDate.safeParse(value).error?.issues[0].message).toBe(
			'Invalid date format (use YYYY-MM-DD)'
		);
	});
});

describe('apiListLimit', () => {
	it('defaults to 50', () => {
		expect(apiListLimit.parse(undefined)).toBe(50);
	});

	it('coerces a query-string number', () => {
		expect(apiListLimit.parse('25')).toBe(25);
	});

	it.each(['1', '200'])('accepts the bound %s', (value) => {
		expect(apiListLimit.safeParse(value).success).toBe(true);
	});

	it.each(['0', '201', '2.5', 'abc'])('rejects %s', (value) => {
		expect(apiListLimit.safeParse(value).success).toBe(false);
	});
});

describe('withPairedDateRange', () => {
	const schema = withPairedDateRange(
		z.object({ startDate: apiDate.optional(), endDate: apiDate.optional() })
	);

	it('accepts no range and a full range', () => {
		expect(schema.safeParse({}).success).toBe(true);
		expect(schema.safeParse({ startDate: '2026-01-01', endDate: '2026-01-31' }).success).toBe(true);
	});

	it.each([{ startDate: '2026-01-01' }, { endDate: '2026-01-31' }])(
		'rejects a one-sided range %j on startDate',
		(query) => {
			const issue = schema.safeParse(query).error?.issues[0];

			expect(issue?.message).toBe('startDate and endDate must be given together');
			expect(issue?.path).toEqual(['startDate']);
		}
	);

	it('keeps the inner schema working, including its own refinements', () => {
		const withMonth = withPairedDateRange(
			z.object({
				startDate: apiDate.optional(),
				endDate: apiDate.optional(),
				month: z.number().optional()
			})
		).refine((query) => query.month !== 13, 'no month 13');

		expect(withMonth.safeParse({ month: 13 }).success).toBe(false);
		expect(withMonth.safeParse({ startDate: 'nope', endDate: '2026-01-01' }).success).toBe(false);
	});
});
