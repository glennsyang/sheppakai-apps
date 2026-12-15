import { describe, expect, it } from 'vitest';

import { couldBuyText, formatAccountCash, formatCash } from './cash';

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

describe('formatAccountCash', () => {
	it('shows CAD Cash as formatCash does', () => {
		expect(formatAccountCash('-5', 'CAD')).toEqual({ text: '−$5.00', belowZero: true });
	});

	it('names USD Cash, so it never reads as CAD', () => {
		expect(formatAccountCash('20', 'USD')).toEqual({ text: '$20.00 USD', belowZero: false });
	});
});

describe('couldBuyText', () => {
	it('says what the Cash buys', () => {
		expect(couldBuyText({ cash: '25', baseCurrency: 'CAD' }, '0.555555', 'XEQT')).toBe(
			'$25.00 buys 0.555555 XEQT'
		);
	});

	it('names USD Cash, so it never reads as CAD', () => {
		expect(couldBuyText({ cash: '20', baseCurrency: 'USD' }, '0.066666', 'VTI')).toBe(
			'$20.00 USD buys 0.066666 VTI'
		);
	});

	it('says nothing with no Account chosen, no Cash or no quantity', () => {
		expect(couldBuyText(null, '1', 'VTI')).toBeNull();
		expect(couldBuyText({ cash: null, baseCurrency: 'CAD' }, '1', 'VTI')).toBeNull();
		expect(couldBuyText({ cash: '25', baseCurrency: 'CAD' }, null, 'VTI')).toBeNull();
	});
});
