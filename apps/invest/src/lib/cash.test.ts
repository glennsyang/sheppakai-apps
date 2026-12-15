import { describe, expect, it } from 'vitest';

import { formatCash } from './cash';

describe('formatCash', () => {
	it.each([
		['20.5', { text: '$20.50', belowZero: false }],
		['-5', { text: '−$5.00', belowZero: true }],
		['-0.004', { text: '$0.00', belowZero: false }],
		['1234.565', { text: '$1,234.57', belowZero: false }]
	])('shows %s as %o', (cash, expected) => {
		expect(formatCash(cash)).toEqual(expected);
	});
});
