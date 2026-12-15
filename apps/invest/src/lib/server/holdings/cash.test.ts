import { describe, expect, it } from 'vitest';

import { dec } from '#lib/decimal.js';

import {
	type CashAccount,
	cashBefore,
	type CashTransaction,
	deriveCash,
	sharesCashBuys,
	totalCashCad
} from './cash';

const tfsa = (cashStart: CashAccount['cashStart']): CashAccount => ({
	id: 'tfsa',
	baseCurrency: 'CAD',
	cashStart
});

/** A CAD Buy in the TFSA. */
function buy(
	date: string,
	quantity: string,
	price: string,
	extra: Partial<CashTransaction> = {}
): CashTransaction {
	return {
		accountId: 'tfsa',
		type: 'buy',
		date,
		quantity,
		price,
		commission: '0',
		amount: '0',
		fxRate: '1',
		currency: 'CAD',
		...extra
	};
}

const sell = (
	date: string,
	quantity: string,
	price: string,
	extra: Partial<CashTransaction> = {}
) => buy(date, quantity, price, { type: 'sell', ...extra });

const dividend = (date: string, amount: string, extra: Partial<CashTransaction> = {}) =>
	buy(date, '0', '0', { type: 'dividend', amount, ...extra });

/** A Cash transaction in the TFSA: no Security, so no currency of its own (its base currency). */
const cashMove = (
	type: 'deposit' | 'withdrawal' | 'cash_correction',
	date: string,
	amount: string,
	extra: Partial<CashTransaction> = {}
) => buy(date, '0', '0', { type, amount, currency: null, ...extra });

/** The TFSA's Cash as a plain string, or `null`. */
function cash(account: CashAccount, transactions: CashTransaction[]) {
	return deriveCash(account, transactions)?.toString() ?? null;
}

describe('deriveCash', () => {
	it('is null, not zero, for an Account with no cash start', () => {
		expect(cash(tfsa(null), [buy('2026-12-15', '1', '4.5')])).toBeNull();
	});

	it('takes a Buy on the cash start day from the opening amount: $25 − $4.50 = $20.50', () => {
		expect(cash(tfsa({ date: '2026-12-15', amount: '25' }), [buy('2026-12-15', '1', '4.5')])).toBe(
			'20.5'
		);
	});

	it('ignores Transactions dated before the cash start', () => {
		const start = { date: '2026-12-15', amount: '25' };
		expect(
			cash(tfsa(start), [
				buy('2026-12-14', '100', '50'),
				sell('2026-12-14', '1', '50'),
				dividend('2026-12-14', '3')
			])
		).toBe('25');
	});

	it('takes a Buy’s cost including Commission', () => {
		expect(
			cash(tfsa({ date: '2026-12-01', amount: '100' }), [
				buy('2026-12-02', '2', '10', { commission: '4.95' })
			])
		).toBe('75.05');
	});

	it('adds a Sell’s proceeds after Commission', () => {
		expect(
			cash(tfsa({ date: '2026-12-01', amount: '0' }), [
				sell('2026-12-02', '3', '12.5', { commission: '4.95' })
			])
		).toBe('32.55');
	});

	it('adds a Dividend’s net amount', () => {
		expect(
			cash(tfsa({ date: '2026-12-01', amount: '0' }), [dividend('2026-12-02', '1.2345')])
		).toBe('1.2345');
	});

	it('leaves only the pennies after a reinvested Dividend', () => {
		// Wealthsimple pays $12.37 and two days later buys 0.412 shares at $29.99 ($12.35588).
		expect(
			cash(tfsa({ date: '2026-12-01', amount: '25' }), [
				dividend('2026-12-03', '12.37'),
				buy('2026-12-05', '0.412', '29.99')
			])
		).toBe('25.01412');
	});

	it('goes below zero rather than refusing a Buy it can’t cover', () => {
		expect(cash(tfsa({ date: '2026-12-01', amount: '25' }), [buy('2026-12-02', '1', '30')])).toBe(
			'-5'
		);
	});

	it('takes a USD Buy from a CAD Account at the Buy’s own FX rate', () => {
		// 2 × 50 USD + 1 USD commission = 101 USD × 1.37 = 138.37 CAD.
		expect(
			cash(tfsa({ date: '2026-12-01', amount: '200' }), [
				buy('2026-12-02', '2', '50', { commission: '1', currency: 'USD', fxRate: '1.37' })
			])
		).toBe('61.63');
	});

	it('counts a USD Security in a USD Account in USD, ignoring the FX rate', () => {
		const usd: CashAccount = {
			id: 'tfsa',
			baseCurrency: 'USD',
			cashStart: { date: '2026-12-01', amount: '200' }
		};
		expect(cash(usd, [buy('2026-12-02', '2', '50', { currency: 'USD', fxRate: '1.37' })])).toBe(
			'100'
		);
	});

	it('is null when a CAD Transaction in a USD Account has no USD rate to convert at', () => {
		const usd: CashAccount = {
			id: 'tfsa',
			baseCurrency: 'USD',
			cashStart: { date: '2026-12-01', amount: '200' }
		};
		expect(cash(usd, [buy('2026-12-02', '1', '10')])).toBeNull();
	});

	it('ignores other Accounts', () => {
		expect(
			cash(tfsa({ date: '2026-12-01', amount: '25' }), [
				buy('2026-12-15', '1', '4.5', { accountId: 'rrsp' })
			])
		).toBe('25');
	});
});

describe('deriveCash with Cash transactions', () => {
	const start = { date: '2026-12-15', amount: '25' };

	it('adds a Deposit: $25 → Add cash $25 → $50', () => {
		expect(cash(tfsa(start), [cashMove('deposit', '2026-12-15', '25')])).toBe('50');
	});

	it('takes a Withdrawal', () => {
		expect(cash(tfsa(start), [cashMove('withdrawal', '2026-12-16', '10.5')])).toBe('14.5');
	});

	it('adds a Cash correction’s signed difference: $50 → Set cash to $49.98 → $49.98', () => {
		expect(
			cash(tfsa(start), [
				cashMove('deposit', '2026-12-15', '25'),
				cashMove('cash_correction', '2026-12-16', '-0.02')
			])
		).toBe('49.98');
	});

	it('ignores Cash transactions dated before the cash start', () => {
		expect(
			cash(tfsa(start), [
				cashMove('deposit', '2026-12-14', '100'),
				cashMove('withdrawal', '2026-12-14', '5'),
				cashMove('cash_correction', '2026-12-14', '7')
			])
		).toBe('25');
	});

	it('counts a Deposit in a USD Account in USD, whatever its FX rate', () => {
		const usd: CashAccount = { id: 'tfsa', baseCurrency: 'USD', cashStart: start };
		expect(cash(usd, [cashMove('deposit', '2026-12-15', '10', { fxRate: '1.4' })])).toBe('35');
	});
});

describe('cashBefore', () => {
	const start = { date: '2026-12-15', amount: '25' };
	const at = (date: string, entryOrder: number) => ({ date, entryOrder });

	it('counts Transactions on earlier dates, and on the same date only those entered before', () => {
		const transactions = [
			{ ...cashMove('deposit', '2026-12-15', '10'), ...at('2026-12-15', 5) },
			{ ...cashMove('deposit', '2026-12-16', '1'), ...at('2026-12-16', 1) },
			{ ...cashMove('deposit', '2026-12-16', '2'), ...at('2026-12-16', 3) },
			{ ...cashMove('deposit', '2026-12-17', '4'), ...at('2026-12-17', 0) }
		];

		expect(cashBefore(tfsa(start), transactions, at('2026-12-16', 3))?.toString()).toBe('36');
	});

	it('is null for an Account with no cash start', () => {
		expect(cashBefore(tfsa(null), [], at('2026-12-16', 1))).toBeNull();
	});
});

describe('totalCashCad', () => {
	const start = { date: '2026-12-01', amount: '0' };

	it('is null when no Account has a cash start', () => {
		expect(totalCashCad([{ baseCurrency: 'CAD', cashStart: null, cash: null }], '1.37')).toBeNull();
	});

	it('adds CAD Cash, below-zero included, and USD Cash at the latest USD/CAD', () => {
		expect(
			totalCashCad(
				[
					{ baseCurrency: 'CAD', cashStart: start, cash: dec('20.5') },
					{ baseCurrency: 'CAD', cashStart: start, cash: dec('-5') },
					{ baseCurrency: 'CAD', cashStart: null, cash: null },
					{ baseCurrency: 'USD', cashStart: start, cash: dec('10') }
				],
				'1.37'
			)
		).toEqual({ totalCad: '29.2', awaitingUsdCad: 0, uncountable: 0 });
	});

	it('leaves out USD Cash while there is no stored USD/CAD, and counts it', () => {
		expect(
			totalCashCad(
				[
					{ baseCurrency: 'CAD', cashStart: start, cash: dec('20.5') },
					{ baseCurrency: 'USD', cashStart: start, cash: dec('10') }
				],
				null
			)
		).toEqual({ totalCad: '20.5', awaitingUsdCad: 1, uncountable: 0 });
	});

	it('counts an Account with a cash start whose Cash can’t be worked out, never silently', () => {
		expect(
			totalCashCad(
				[
					{ baseCurrency: 'CAD', cashStart: start, cash: dec('20.5') },
					{ baseCurrency: 'USD', cashStart: start, cash: null }
				],
				'1.37'
			)
		).toEqual({ totalCad: '20.5', awaitingUsdCad: 0, uncountable: 1 });
	});

	it('still shows a total when every Account with a cash start can’t be counted', () => {
		expect(totalCashCad([{ baseCurrency: 'USD', cashStart: start, cash: null }], '1.37')).toEqual({
			totalCad: '0',
			awaitingUsdCad: 0,
			uncountable: 1
		});
	});
});

describe('sharesCashBuys', () => {
	const cad = { currency: 'CAD', baseCurrency: 'CAD', usdCad: null } as const;

	it('divides CAD Cash by a CAD close, to 6 dp rounded down', () => {
		expect(sharesCashBuys({ ...cad, cash: dec(25), close: '45' })).toBe('0.555555');
	});

	it('converts CAD Cash to USD at the latest USD/CAD for a USD Security', () => {
		// $100 CAD at 1.25 is $80 USD; at $30 that is 2.666666 shares.
		expect(
			sharesCashBuys({ ...cad, currency: 'USD', usdCad: '1.25', cash: dec(100), close: '30' })
		).toBe('2.666666');
	});

	it('converts USD Cash to CAD at the latest USD/CAD for a CAD Security', () => {
		// $10 USD at 1.4 is $14 CAD; at $3 that is 4.666666 shares.
		expect(
			sharesCashBuys({
				cash: dec(10),
				close: '3',
				currency: 'CAD',
				baseCurrency: 'USD',
				usdCad: '1.4'
			})
		).toBe('4.666666');
	});

	it('shows nothing for a USD Security from a CAD Account with no USD/CAD stored', () => {
		expect(sharesCashBuys({ ...cad, currency: 'USD', cash: dec(100), close: '30' })).toBeNull();
	});

	it('shows nothing while the Security has no close', () => {
		expect(sharesCashBuys({ ...cad, cash: dec(25), close: null })).toBeNull();
	});

	it('shows nothing with no cash start, no Cash or Cash below zero', () => {
		expect(sharesCashBuys({ ...cad, cash: null, close: '45' })).toBeNull();
		expect(sharesCashBuys({ ...cad, cash: dec(0), close: '45' })).toBeNull();
		expect(sharesCashBuys({ ...cad, cash: dec(-5), close: '45' })).toBeNull();
	});

	it('shows 0 when Cash is too little for a millionth of a share', () => {
		expect(sharesCashBuys({ ...cad, cash: dec('0.0001'), close: '1000' })).toBe('0');
	});
});
