import { describe, expect, it } from 'vitest';

import { deriveHoldings, type HoldingSplit, type HoldingTransaction } from './derive';

let order = 0;

function tx(
	type: 'buy' | 'sell',
	date: string,
	quantity: string,
	price: string,
	extra: Partial<HoldingTransaction> = {}
): HoldingTransaction {
	order += 1;
	return {
		id: `t${order}`,
		accountId: 'tfsa',
		securityId: 'vti',
		type,
		date,
		entryOrder: order,
		quantity,
		price,
		commission: '0',
		amount: '0',
		fxRate: '1',
		...extra
	};
}

/** A Dividend of `amount` received (net, native) in the TFSA's VTI. */
function dividend(date: string, amount: string, extra: Partial<HoldingTransaction> = {}) {
	return tx('buy', date, '0', '0', { type: 'dividend', amount, ...extra });
}

/** The one holding's figures as plain strings (full precision). */
function only(transactions: HoldingTransaction[], splits: HoldingSplit[] = []) {
	const result = deriveHoldings(transactions, splits);
	if (!result.ok) throw new Error('unexpected refusal');
	expect(result.holdings).toHaveLength(1);
	const h = result.holdings[0];
	return {
		quantity: h.quantity.toString(),
		costNative: h.costNative.toString(),
		costCad: h.costCad.toString(),
		averageCostNative: h.averageCostNative?.toFixed(4) ?? null,
		averageCostCad: h.averageCostCad?.toFixed(4) ?? null,
		realizedNative: h.realizedNative.toString(),
		realizedCad: h.realizedCad.toString(),
		dividendsNative: h.dividendsNative.toString(),
		dividendsCad: h.dividendsCad.toString(),
		boughtNative: h.boughtNative.toString(),
		boughtCad: h.boughtCad.toString()
	};
}

describe('deriveHoldings', () => {
	it('adds commission to the cost of a buy, in native and in CAD at its own rate', () => {
		expect(
			only([tx('buy', '2024-01-10', '10', '100', { commission: '5', fxRate: '1.35' })])
		).toEqual({
			quantity: '10',
			costNative: '1005',
			costCad: '1356.75',
			averageCostNative: '100.5000',
			averageCostCad: '135.6750',
			realizedNative: '0',
			realizedCad: '0',
			dividendsNative: '0',
			dividendsCad: '0',
			boughtNative: '1005',
			boughtCad: '1356.75'
		});
	});

	// Worked by hand: two buys make 20 shares costing 2,200 USD / 2,980 CAD (avg 110 / 149).
	const buys = () => [
		tx('buy', '2024-01-10', '10', '100', { fxRate: '1.30' }),
		tx('buy', '2024-02-10', '10', '120', { fxRate: '1.40' })
	];
	// Sells 5 at 130 less 10 commission at 1.35: proceeds 640 USD / 864 CAD against a cost of
	// 550 USD / 745 CAD.
	const partialSell = () =>
		tx('sell', '2024-03-10', '5', '130', { commission: '10', fxRate: '1.35' });

	it('removes qty × average on a partial sell and leaves the average unchanged', () => {
		expect(only([...buys(), partialSell()])).toMatchObject({
			quantity: '15',
			costNative: '1650',
			costCad: '2235',
			averageCostNative: '110.0000',
			averageCostCad: '149.0000',
			realizedNative: '90',
			realizedCad: '119'
		});
	});

	it('answers the realized gain of each sell, in native and in CAD at its own rate', () => {
		const sell = partialSell();
		// Sells the other 15 at 100 at 1.25: 1,500 USD / 1,875 CAD against 1,650 USD / 2,235 CAD.
		const sellOut = tx('sell', '2024-04-10', '15', '100', { fxRate: '1.25' });

		const result = deriveHoldings([...buys(), sell, sellOut], []);

		if (!result.ok) throw new Error('unexpected below-zero');
		const gain = (id: string) => {
			const realized = result.realized.get(id);
			return realized && [realized.native.toString(), realized.cad.toString()];
		};
		expect(gain(sell.id)).toEqual(['90', '119']);
		expect(gain(sellOut.id)).toEqual(['-150', '-360']);
	});

	it('starts the average fresh after a sell-out, keeping the earlier realized gains', () => {
		expect(
			only([
				...buys(),
				partialSell(),
				tx('sell', '2024-04-10', '15', '100', { fxRate: '1.25' }),
				tx('buy', '2024-05-10', '4', '50', { fxRate: '1.5' })
			])
		).toMatchObject({
			quantity: '4',
			costNative: '200',
			costCad: '300',
			averageCostNative: '50.0000',
			averageCostCad: '75.0000',
			realizedNative: '-60',
			realizedCad: '-241'
		});
	});

	it('keeps what every buy cost, shares since sold included (the Total return base)', () => {
		expect(
			only([
				...buys(),
				partialSell(),
				tx('sell', '2024-04-10', '15', '100', { fxRate: '1.25' }),
				tx('buy', '2024-05-10', '4', '50', { fxRate: '1.5' })
			])
		).toMatchObject({ costNative: '200', boughtNative: '2400', boughtCad: '3280' });
	});

	it('has no average cost once sold out', () => {
		expect(
			only([...buys(), tx('sell', '2024-04-10', '20', '100', { fxRate: '1.25' })])
		).toMatchObject({ quantity: '0', costNative: '0', costCad: '0', averageCostNative: null });
	});

	it('keeps a separate holding per account', () => {
		const result = deriveHoldings(
			[
				tx('buy', '2024-01-10', '10', '100'),
				tx('buy', '2024-01-10', '3', '90', { accountId: 'rrsp' })
			],
			[]
		);

		if (!result.ok) throw new Error('unexpected below-zero');
		expect(result.holdings.map((h) => [h.accountId, h.quantity.toString()])).toEqual([
			['tfsa', '10'],
			['rrsp', '3']
		]);
	});

	it('has no float drift on 6 dp quantities × 4 dp prices', () => {
		// 0.1 × 0.7 + 0.2 × 0.7 is 0.20999999999999996 in floats.
		expect(
			only([tx('buy', '2024-01-10', '0.1', '0.7'), tx('buy', '2024-01-11', '0.2', '0.7')])
		).toMatchObject({ quantity: '0.3', costNative: '0.21' });
		expect(only([tx('buy', '2024-01-10', '0.123456', '1234.5678')])).toMatchObject({
			costNative: '152.4148023168'
		});
	});
});

describe('the below-zero guard', () => {
	function belowZeroAt(transactions: HoldingTransaction[]) {
		const result = deriveHoldings(transactions, []);
		return 'belowZero' in result ? result.belowZero : null;
	}

	it('applies Transactions in date order, whatever order they arrive in', () => {
		const sell = tx('sell', '2024-03-01', '5', '110');
		const backDatedBuy = tx('buy', '2024-01-01', '10', '100');

		expect(belowZeroAt([sell, backDatedBuy])).toBeNull();
	});

	it('refuses a sell dated before the buy that covers it, naming the sell and what was held', () => {
		const buy = tx('buy', '2024-03-01', '10', '100');
		const sell = tx('sell', '2024-02-01', '5', '110');

		expect(belowZeroAt([buy, sell])).toEqual({ transaction: sell, held: expect.anything() });
		expect(belowZeroAt([buy, sell])?.held.toString()).toBe('0');
	});

	it('refuses a sell that takes a holding below zero part-way, even if a later buy covers it', () => {
		const sell = tx('sell', '2024-02-01', '15', '110');

		expect(
			belowZeroAt([
				tx('buy', '2024-01-01', '10', '100'),
				sell,
				tx('buy', '2024-03-01', '10', '100')
			])?.transaction
		).toBe(sell);
	});

	it('breaks same-date ties by entry order', () => {
		const sellFirst = tx('sell', '2024-01-01', '5', '110');
		const buySecond = tx('buy', '2024-01-01', '10', '100');
		expect(belowZeroAt([buySecond, sellFirst])?.transaction).toBe(sellFirst);

		const buyFirst = tx('buy', '2024-01-01', '10', '100');
		const sellSecond = tx('sell', '2024-01-01', '5', '110');
		expect(belowZeroAt([sellSecond, buyFirst])).toBeNull();
	});

	it('allows selling exactly what is held, in fractions', () => {
		expect(
			belowZeroAt([
				tx('buy', '2024-01-01', '0.333333', '100'),
				tx('sell', '2024-01-02', '0.333333', '100')
			])
		).toBeNull();
	});
});

describe('dividends', () => {
	it('adds each net amount to the holding, in native and in CAD at its own rate', () => {
		expect(
			only([
				tx('buy', '2024-01-10', '10', '100', { fxRate: '1.35' }),
				dividend('2024-03-15', '12.34', { fxRate: '1.36' }),
				dividend('2024-06-15', '12.5', { fxRate: '1.4' })
			])
		).toMatchObject({
			quantity: '10',
			costNative: '1000',
			dividendsNative: '24.84',
			dividendsCad: '34.2824'
		});
	});

	it('leaves quantity, cost and average cost alone', () => {
		expect(
			only([tx('buy', '2024-01-10', '10', '100'), dividend('2024-03-15', '8.5')])
		).toMatchObject({
			quantity: '10',
			costNative: '1000',
			averageCostNative: '100.0000',
			dividendsNative: '8.5'
		});
	});

	it('keeps dividends received before a sell-out', () => {
		expect(
			only([
				tx('buy', '2024-01-10', '10', '100'),
				dividend('2024-03-15', '5'),
				tx('sell', '2024-04-01', '10', '100'),
				dividend('2024-04-15', '5')
			])
		).toMatchObject({ quantity: '0', dividendsNative: '10' });
	});

	function noPriorBuyAt(transactions: HoldingTransaction[]) {
		const result = deriveHoldings(transactions, []);
		return 'noPriorBuy' in result ? result.noPriorBuy : null;
	}

	it('refuses a dividend with no buy of the security in that account', () => {
		const paid = dividend('2024-03-15', '5');
		expect(noPriorBuyAt([tx('buy', '2024-01-10', '10', '100', { accountId: 'rrsp' }), paid])).toBe(
			paid
		);
	});

	it('refuses a dividend dated before the first buy, and allows one on the same date', () => {
		const early = dividend('2024-01-09', '5');
		expect(noPriorBuyAt([tx('buy', '2024-01-10', '10', '100'), early])).toBe(early);

		const sameDay = dividend('2024-01-10', '5');
		expect(noPriorBuyAt([sameDay, tx('buy', '2024-01-10', '10', '100')])).toBeNull();
	});
});

/** A Split of the TSX's VTI: `numerator` new shares for every `denominator` old ones. */
function split(exDate: string, numerator: string, denominator: string): HoldingSplit {
	return { securityId: 'vti', exDate, numerator, denominator };
}

describe('splits', () => {
	// Worked by hand: 10 shares costing 1,000 USD / 1,300 CAD (avg 100 / 130).
	const bought = () => tx('buy', '2024-01-10', '10', '100', { fxRate: '1.30' });

	it('multiplies quantity and divides average cost from the ex-date, leaving cost unchanged', () => {
		expect(only([bought()], [split('2024-06-10', '2', '1')])).toMatchObject({
			quantity: '20',
			costNative: '1000',
			costCad: '1300',
			averageCostNative: '50.0000',
			averageCostCad: '65.0000',
			realizedNative: '0',
			boughtNative: '1000'
		});
	});

	it('consolidates, keeping a fraction of a share', () => {
		expect(
			only([tx('buy', '2024-01-10', '15', '10')], [split('2024-06-10', '1', '10')])
		).toMatchObject({ quantity: '1.5', costNative: '150', averageCostNative: '100.0000' });
	});

	it('keeps a consolidation fraction to 6 dp, rounded down', () => {
		expect(
			only([tx('buy', '2024-01-10', '10', '3')], [split('2024-06-10', '1', '3')])
		).toMatchObject({ quantity: '3.333333', costNative: '30' });
	});

	it('leaves Transactions before the ex-date in pre-split shares, and applies before those on it', () => {
		// A buy of 10 pre-split, a 3-for-2 split (15), then a buy of 5 on the ex-date in new shares.
		expect(
			only(
				[bought(), tx('buy', '2024-06-10', '5', '40', { fxRate: '1.30' })],
				[split('2024-06-10', '3', '2')]
			)
		).toMatchObject({ quantity: '20', costNative: '1200' });
	});

	it('has no effect on a holding of another security, or before the holding exists', () => {
		const other = { ...split('2024-06-10', '2', '1'), securityId: 'vfv' };
		const early = split('2023-01-10', '4', '1');
		expect(only([bought()], [other, early])).toMatchObject({ quantity: '10' });
	});

	it('applies to every account holding the security', () => {
		const result = deriveHoldings(
			[bought(), tx('buy', '2024-01-11', '4', '100', { accountId: 'rrsp' })],
			[split('2024-06-10', '2', '1')]
		);
		expect(result.ok && result.holdings.map((h) => h.quantity.toString())).toEqual(['20', '8']);
	});

	it('lets a sell after a split sell the post-split shares', () => {
		expect(
			only([bought(), tx('sell', '2024-07-01', '20', '60')], [split('2024-06-10', '2', '1')])
		).toMatchObject({ quantity: '0', realizedNative: '200' });
	});

	it('refuses a sell after a consolidation that sells more than the consolidated holding', () => {
		const sell = tx('sell', '2024-07-01', '2', '1000');
		const result = deriveHoldings([bought(), sell], [split('2024-06-10', '1', '10')]);
		if (!('belowZero' in result)) throw new Error('expected a refusal');
		expect(result.belowZero.transaction).toBe(sell);
		expect(result.belowZero.held.toString()).toBe('1');
	});
});
