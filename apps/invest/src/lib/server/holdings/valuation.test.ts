import { describe, expect, it } from 'vitest';

import { dec } from '#lib/decimal.js';
import type { Currency, Market } from '#lib/securities.js';

import type { Holding } from './derive';
import { valueHoldings, type ValuationInput } from './valuation';

const SECURITIES = new Map<string, { currency: Currency; market: Market }>([
	['xeqt', { currency: 'CAD', market: 'TSX' }],
	['vti', { currency: 'USD', market: 'US' }]
]);

function holding(
	securityId: string,
	quantity: string,
	costNative: string,
	extra: Partial<Record<keyof Holding, string>> = {}
): Holding {
	const d = (key: keyof Holding, fallback: string) => dec(extra[key] ?? fallback);
	return {
		accountId: extra.accountId ?? 'tfsa',
		securityId,
		quantity: dec(quantity),
		costNative: dec(costNative),
		costCad: d('costCad', costNative),
		averageCostNative: null,
		averageCostCad: null,
		realizedNative: d('realizedNative', '0'),
		realizedCad: d('realizedCad', '0'),
		dividendsNative: d('dividendsNative', '0'),
		dividendsCad: d('dividendsCad', '0'),
		boughtNative: d('boughtNative', costNative),
		boughtCad: d('boughtCad', extra.costCad ?? costNative)
	};
}

function input(overrides: Partial<ValuationInput>): ValuationInput {
	const holdings = overrides.holdings ?? [];
	return {
		holdings,
		holdingsOn: { latest: holdings, previous: holdings },
		securities: SECURITIES,
		recentCloses: new Map(),
		tradingDates: { latest: undefined, previous: undefined },
		marketLatest: new Map(),
		usdCad: [],
		splits: [],
		today: '2026-12-02',
		...overrides
	};
}

const XEQT_CLOSES = new Map([
	[
		'xeqt',
		[
			{ date: '2026-12-02', close: '32' },
			{ date: '2026-12-01', close: '31' }
		]
	]
]);
const TRADING_DATES = { latest: '2026-12-02', previous: '2026-12-01' };

describe('valueHoldings', () => {
	it('values a CAD holding at its latest close and its daily change against the close before', () => {
		const result = valueHoldings(
			input({
				holdings: [holding('xeqt', '10', '300')],
				recentCloses: new Map([
					[
						'xeqt',
						[
							{ date: '2026-12-02', close: '32.5' },
							{ date: '2026-12-01', close: '32' }
						]
					]
				]),
				tradingDates: { latest: '2026-12-02', previous: '2026-12-01' },
				marketLatest: new Map([['TSX', '2026-12-02']])
			})
		);

		expect(result.holdings).toEqual([
			expect.objectContaining({
				securityId: 'xeqt',
				latestClose: { date: '2026-12-02', close: '32.5', stale: false },
				valueNative: '325',
				valueCad: '325',
				todayNative: '5',
				todayPctNative: '0.015625',
				todayCad: '5',
				todayPctCad: '0.015625'
			})
		]);
		expect(result.portfolio).toMatchObject({
			valueCad: '325',
			todayCad: '5',
			todayPct: '0.015625'
		});
	});

	it('values a USD holding at the latest USD/CAD, and its daily change at the FX on or before each close date', () => {
		const result = valueHoldings(
			input({
				holdings: [holding('vti', '10', '2500', { costCad: '3400' })],
				recentCloses: new Map([
					[
						'vti',
						[
							{ date: '2026-11-30', close: '300' },
							{ date: '2026-11-27', close: '290' }
						]
					]
				]),
				tradingDates: { latest: '2026-11-30', previous: '2026-11-27' },
				marketLatest: new Map([['US', '2026-11-30']]),
				// No rate on Friday the 27th: Thursday's applies. A rate after the close is the latest.
				usdCad: [
					{ date: '2026-11-26', rate: '1.4' },
					{ date: '2026-11-30', rate: '1.42' },
					{ date: '2026-12-01', rate: '1.43' }
				]
			})
		);

		const [vti] = result.holdings;
		expect(vti).toMatchObject({
			valueNative: '3000',
			valueCad: '4290',
			todayNative: '100',
			// 10 × (300 × 1.42 − 290 × 1.4)
			todayCad: '200'
		});
		expect(dec(vti?.todayPctCad ?? '0').toFixed(6)).toBe('0.049261'); // 200 ÷ 4060
		expect(result.portfolio).toMatchObject({ valueCad: '4290', todayCad: '200' });
	});

	it('shows only the currency move for a US holding on a US-only holiday', () => {
		// US Thanksgiving: the TSX traded on the 26th, US markets didn't.
		const result = valueHoldings(
			input({
				holdings: [holding('vti', '10', '2500'), holding('xeqt', '10', '300')],
				recentCloses: new Map([
					[
						'vti',
						[
							{ date: '2026-11-25', close: '300' },
							{ date: '2026-11-24', close: '295' }
						]
					],
					[
						'xeqt',
						[
							{ date: '2026-11-26', close: '33' },
							{ date: '2026-11-25', close: '32' }
						]
					]
				]),
				tradingDates: { latest: '2026-11-26', previous: '2026-11-25' },
				marketLatest: new Map([
					['US', '2026-11-25'],
					['TSX', '2026-11-26']
				]),
				usdCad: [
					{ date: '2026-11-25', rate: '1.4' },
					{ date: '2026-11-26', rate: '1.41' }
				]
			})
		);

		const [vti, xeqt] = result.holdings;
		expect(vti).toMatchObject({
			latestClose: { date: '2026-11-25', close: '300', stale: false },
			todayNative: '0',
			todayCad: '30' // 10 × 300 × (1.41 − 1.4)
		});
		expect(xeqt).toMatchObject({ todayCad: '10' });
		expect(result.portfolio.todayCad).toBe('40');
	});

	it('marks a close older than its Market’s newest as stale, and a never-priced Security as awaiting price', () => {
		const result = valueHoldings(
			input({
				holdings: [
					holding('vti', '10', '2500'),
					holding('xeqt', '10', '300'),
					holding('vfv', '5', '500')
				],
				securities: new Map([...SECURITIES, ['vfv', { currency: 'CAD', market: 'TSX' }]]),
				recentCloses: new Map([
					['vti', [{ date: '2026-11-30', close: '300' }]],
					['xeqt', [{ date: '2026-11-27', close: '32' }]]
				]),
				tradingDates: { latest: '2026-12-01', previous: '2026-11-30' },
				marketLatest: new Map([
					['US', '2026-11-30'],
					['TSX', '2026-12-01']
				]),
				usdCad: [{ date: '2026-12-01', rate: '1.4' }]
			})
		);

		const [vti, xeqt, vfv] = result.holdings;
		expect(vti?.latestClose).toEqual({ date: '2026-11-30', close: '300', stale: false });
		expect(xeqt?.latestClose).toEqual({ date: '2026-11-27', close: '32', stale: true });
		expect(vfv).toMatchObject({
			latestClose: null,
			valueNative: null,
			valueCad: null,
			todayCad: null,
			totalReturnCad: null
		});
		expect(result.portfolio).toMatchObject({ valueCad: '4520', awaitingPrice: 1 });
	});

	it('counts realized gains and net dividends in total return, on the cost of every share bought, sold-out holdings included', () => {
		const result = valueHoldings(
			input({
				holdings: [
					holding('vti', '10', '2500', {
						costCad: '3400',
						realizedNative: '100',
						realizedCad: '135',
						dividendsNative: '50',
						dividendsCad: '68',
						boughtNative: '3250',
						boughtCad: '4012'
					}),
					holding('xeqt', '0', '0', { realizedCad: '40', dividendsCad: '10', boughtCad: '200' }),
					// Awaiting price: left out of the return rather than counted as worth nothing.
					holding('vfv', '5', '500')
				],
				securities: new Map([...SECURITIES, ['vfv', { currency: 'CAD', market: 'TSX' }]]),
				recentCloses: new Map([['vti', [{ date: '2026-12-01', close: '300' }]]]),
				tradingDates: { latest: '2026-12-01', previous: undefined },
				usdCad: [{ date: '2026-12-01', rate: '1.4' }]
			})
		);

		expect(result.holdings.map((h) => h.securityId)).toEqual(['vti', 'vfv']);
		expect(result.holdings[0]).toMatchObject({
			// 3000 + 100 + 50 − 2500, on 3250 bought
			totalReturnNative: { amount: '650', pct: '0.2' },
			// 4200 + 135 + 68 − 3400, on 4012 bought
			totalReturnCad: { amount: '1003', pct: '0.25' },
			todayCad: null
		});
		expect(result.portfolio).toMatchObject({
			valueCad: '4200',
			investedCad: '4212', // 4012 + 200
			totalReturnCad: '1053',
			totalReturnPct: '0.25',
			todayCad: null
		});
	});

	it('shows a USD holding’s close and native figures while no USD/CAD is stored, left out of the CAD totals', () => {
		const result = valueHoldings(
			input({
				holdings: [holding('vti', '10', '2500', { costCad: '3400' }), holding('xeqt', '10', '300')],
				recentCloses: new Map([
					['vti', [{ date: '2026-12-01', close: '300' }]],
					['xeqt', [{ date: '2026-12-01', close: '32' }]]
				]),
				tradingDates: { latest: '2026-12-01', previous: undefined },
				marketLatest: new Map([
					['US', '2026-12-01'],
					['TSX', '2026-12-01']
				]),
				usdCad: []
			})
		);

		expect(result.holdings[0]).toMatchObject({
			latestClose: { date: '2026-12-01', close: '300', stale: false },
			valueNative: '3000',
			valueCad: null,
			totalReturnNative: { amount: '500', pct: '0.2' },
			totalReturnCad: null
		});
		expect(result.portfolio).toMatchObject({
			valueCad: '320',
			investedCad: '300',
			awaitingPrice: 0,
			awaitingUsdCad: 1
		});
	});

	it('treats a Holding whose Security is unknown as awaiting price, not as USD', () => {
		const result = valueHoldings(
			input({
				holdings: [holding('gone', '10', '300')],
				recentCloses: new Map([['gone', [{ date: '2026-12-01', close: '32' }]]]),
				usdCad: [{ date: '2026-12-01', rate: '1.4' }]
			})
		);

		expect(result.holdings[0]).toMatchObject({ latestClose: null, valueCad: null });
		expect(result.portfolio).toMatchObject({ valueCad: null, awaitingPrice: 1 });
	});

	it('gives the portfolio no value or total return, never 0, while every Holding awaits a price', () => {
		const result = valueHoldings(input({ holdings: [holding('xeqt', '10', '300')] }));

		expect(result.portfolio).toMatchObject({
			valueCad: null,
			investedCad: '0',
			totalReturnCad: null,
			totalReturnPct: null,
			awaitingPrice: 1
		});
	});

	it('gives no total return while every held Holding awaits a price, even with sold-out gains', () => {
		const result = valueHoldings(
			input({
				holdings: [
					holding('vti', '10', '2500'),
					holding('xeqt', '0', '0', { realizedCad: '40', boughtCad: '200' })
				]
			})
		);

		expect(result.portfolio).toMatchObject({
			valueCad: null,
			totalReturnCad: null,
			totalReturnPct: null
		});
	});

	it('gives no total return while one Holding awaits a price and another USD/CAD, even with sold-out gains', () => {
		const result = valueHoldings(
			input({
				holdings: [
					holding('vfv', '5', '500'),
					holding('vti', '10', '2500'),
					holding('xeqt', '0', '0', { realizedCad: '40', boughtCad: '200' })
				],
				securities: new Map([...SECURITIES, ['vfv', { currency: 'CAD', market: 'TSX' }]]),
				recentCloses: new Map([['vti', [{ date: '2026-12-01', close: '300' }]]])
			})
		);

		expect(result.portfolio).toMatchObject({
			totalReturnCad: null,
			totalReturnPct: null,
			awaitingPrice: 1,
			awaitingUsdCad: 1
		});
	});

	it('still gives a total return, and a daily change of 0, once everything is sold', () => {
		const result = valueHoldings(
			input({
				holdings: [holding('xeqt', '0', '0', { realizedCad: '40', boughtCad: '200' })],
				tradingDates: TRADING_DATES
			})
		);

		expect(result.portfolio).toMatchObject({
			valueCad: null,
			todayCad: '0',
			totalReturnCad: '40',
			totalReturnPct: '0.2'
		});
	});

	it('gives a return but no percentage on shares that cost nothing', () => {
		const result = valueHoldings(
			input({
				holdings: [holding('xeqt', '10', '0')],
				recentCloses: XEQT_CLOSES,
				tradingDates: TRADING_DATES
			})
		);

		expect(result.holdings[0]).toMatchObject({
			totalReturnNative: { amount: '320', pct: null },
			totalReturnCad: { amount: '320', pct: null }
		});
	});

	it('leaves a Security bought on the latest close date out of the daily change until it has a price', () => {
		const bought = holding('xeqt', '10', '300');
		const result = valueHoldings(
			input({
				holdings: [bought],
				holdingsOn: { latest: [bought], previous: [] },
				tradingDates: TRADING_DATES
			})
		);

		expect(result.portfolio).toMatchObject({ todayCad: null, awaitingPrice: 1 });
	});

	it('measures a USD holding bought on the latest close date against its cost in each currency', () => {
		const bought = holding('vti', '1', '100', { costCad: '150' });
		const result = valueHoldings(
			input({
				holdings: [bought],
				holdingsOn: { latest: [bought], previous: [] },
				recentCloses: new Map([['vti', [{ date: '2026-12-02', close: '110' }]]]),
				tradingDates: TRADING_DATES,
				usdCad: [{ date: '2026-12-02', rate: '1.4' }]
			})
		);

		expect(result.holdings[0]).toMatchObject({
			todayNative: '10', // 110 − 100
			todayCad: '4' // 110 × 1.4 − 150
		});
	});

	it('counts shares bought on the latest close date from their price, not from the close before', () => {
		// It closed at 31 the day before and 32 that day.
		const bought = holding('xeqt', '100', '3150');
		const result = valueHoldings(
			input({
				holdings: [bought],
				holdingsOn: { latest: [bought], previous: [] },
				recentCloses: XEQT_CLOSES,
				tradingDates: TRADING_DATES
			})
		);

		expect(result.holdings[0]).toMatchObject({ todayNative: '50', todayCad: '50' });
		expect(dec(result.holdings[0]?.todayPctCad ?? '0').toFixed(6)).toBe('0.015873'); // 50 ÷ 3150
		expect(result.portfolio.todayCad).toBe('50');
	});

	it('keeps the daily change of shares sold on the latest close date, measured to their sale price', () => {
		const sold = holding('xeqt', '0', '0', {
			realizedNative: '300',
			realizedCad: '300',
			boughtNative: '3000',
			boughtCad: '3000'
		});
		const result = valueHoldings(
			input({
				holdings: [sold],
				holdingsOn: { latest: [sold], previous: [holding('xeqt', '100', '3000')] },
				recentCloses: XEQT_CLOSES,
				tradingDates: TRADING_DATES
			})
		);

		expect(result.holdings).toEqual([]);
		expect(result.portfolio.todayCad).toBe('200'); // 100 × (33 − 31)
	});

	describe('across a split', () => {
		// 20 shares after a 2-for-1 split.
		const before = holding('xeqt', '10', '1000');
		const after = holding('xeqt', '20', '1000');
		const split = { securityId: 'xeqt', exDate: '2026-12-02', numerator: '2', denominator: '1' };

		it('compares closes either side of the ex-date in the same share terms', () => {
			const result = valueHoldings(
				input({
					holdings: [after],
					holdingsOn: { latest: [after], previous: [before] },
					recentCloses: new Map([
						[
							'xeqt',
							[
								{ date: '2026-12-02', close: '101' },
								{ date: '2026-12-01', close: '200' }
							]
						]
					]),
					tradingDates: TRADING_DATES,
					splits: [split]
				})
			);

			// 20 × 101 against 10 × 200 (= 20 × 100)
			expect(result.holdings[0]).toMatchObject({ valueNative: '2020', todayNative: '20' });
			expect(result.portfolio).toMatchObject({ todayCad: '20', todayPct: '0.01' });
		});

		it('divides a close from before the ex-date by the ratio when it stands in for a later date', () => {
			// No close stored on the ex-date: the 1st's 200 stands in, in post-split terms 100.
			const result = valueHoldings(
				input({
					holdings: [after],
					holdingsOn: { latest: [after], previous: [before] },
					recentCloses: new Map([['xeqt', [{ date: '2026-12-01', close: '200' }]]]),
					tradingDates: TRADING_DATES,
					splits: [split]
				})
			);

			expect(result.holdings[0]).toMatchObject({
				latestClose: { date: '2026-12-01', close: '100', stale: false },
				valueNative: '2000',
				todayNative: '0'
			});
		});

		it('leaves the close of every other Security as it is', () => {
			const result = valueHoldings(
				input({
					holdings: [holding('xeqt', '10', '300')],
					recentCloses: new Map([['xeqt', [{ date: '2026-12-01', close: '30' }]]]),
					tradingDates: TRADING_DATES,
					splits: [{ ...split, securityId: 'vti' }]
				})
			);

			expect(result.holdings[0]).toMatchObject({ valueCad: '300', todayCad: '0' });
		});

		it('values a split with an ex-date after the latest close at the close in post-split terms', () => {
			// Split today, before the Daily update has stored today's close.
			const result = valueHoldings(
				input({
					holdings: [after],
					holdingsOn: { latest: [before], previous: [before] },
					recentCloses: new Map([
						[
							'xeqt',
							[
								{ date: '2026-12-02', close: '202' },
								{ date: '2026-12-01', close: '200' }
							]
						]
					]),
					tradingDates: TRADING_DATES,
					splits: [{ ...split, exDate: '2026-12-03' }],
					today: '2026-12-03'
				})
			);

			expect(result.holdings[0]).toMatchObject({ valueNative: '2020', todayNative: '20' });
		});
	});
});
