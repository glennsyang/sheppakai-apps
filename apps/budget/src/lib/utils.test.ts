import { describe, expect, it } from 'vitest';

import { cn, formatCurrency } from './utils';

describe('cn', () => {
	it('merges class strings', () => {
		expect(cn('foo', 'bar')).toBe('foo bar');
	});

	it('deduplicates conflicting tailwind classes', () => {
		expect(cn('p-2', 'p-4')).toBe('p-4');
	});

	it('handles conditional falsy values', () => {
		expect(cn('base', false, undefined, null, 'end')).toBe('base end');
	});

	it('returns empty string when no classes passed', () => {
		expect(cn()).toBe('');
	});
});

describe('formatCurrency', () => {
	it('formats a positive integer', () => {
		expect(formatCurrency(1000)).toBe('$1,000.00');
	});

	it('formats zero', () => {
		expect(formatCurrency(0)).toBe('$0.00');
	});

	it('formats a negative amount', () => {
		expect(formatCurrency(-250.5)).toBe('-$250.50');
	});

	it('formats a decimal amount', () => {
		expect(formatCurrency(9.99)).toBe('$9.99');
	});

	it('formats a large amount with commas', () => {
		expect(formatCurrency(1_234_567.89)).toBe('$1,234,567.89');
	});
});
