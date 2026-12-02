import { describe, expect, it } from 'vitest';

import { formatLocalTimestamp } from './dates';

describe('formatLocalTimestamp', () => {
	it('formats a timestamp as "MMM DD, YYYY"', () => {
		expect(formatLocalTimestamp('2026-02-01 15:45:32')).toBe('Feb 01, 2026');
		expect(formatLocalTimestamp('2026-12-25 10:00:00')).toBe('Dec 25, 2026');
	});

	it('pads single-digit days', () => {
		expect(formatLocalTimestamp('2026-05-05 10:00:00')).toBe('May 05, 2026');
	});

	it('keeps a date-only value on its own day', () => {
		expect(formatLocalTimestamp('2026-03-01')).toBe('Mar 01, 2026');
	});
});
