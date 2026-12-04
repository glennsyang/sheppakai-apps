import { describe, expect, it } from 'vitest';

import type { Currency } from '#lib/securities.js';

import type { HoldingTransaction } from './derive';
import { buildValueHistory, type ValueHistoryInput } from './value-history';

const CURRENCIES = new Map<string, Currency>([
	['xeqt', 'CAD'],
	['vfv', 'CAD'],
	['vti', 'USD']
]);

let order = 0;
function tx(
	t: Pick<HoldingTransaction, 'securityId' | 'type' | 'date'> & Partial<HoldingTransaction>
): HoldingTransaction {
	order += 1;
	return {
		id: `t${order}`,
		accountId: 'tfsa',
		entryOrder: order,
		quantity: '0',
		price: '0',
		commission: '0',
		amount: '0',
		fxRate: '1',
		...t
	};
}

const closes = (rows: [string, string][]) => rows.map(([date, close]) => ({ date, close }));

function input(overrides: Partial<ValueHistoryInput>): ValueHistoryInput {
	return {
		transactions: [],
		currencies: CURRENCIES,
		closes: new Map(),
		usdCad: [],
		splits: [],
		today: '2026-12-02',
		...overrides
	};
}

describe('buildValueHistory', () => {
	it('values each close date at the latest close on or before it, and steps cost on buys', () => {
		const history = buildValueHistory(
			input({
				transactions: [
					tx({ securityId: 'xeqt', type: 'buy', date: '2026-11-02', quantity: '10', price: '30' }),
					tx({ securityId: 'vfv', type: 'buy', date: '2026-11-03', quantity: '2', price: '100' })
				],
				closes: new Map([
					[
						'xeqt',
						closes([
							['2026-11-02', '31'],
							['2026-11-03', '32'],
							['2026-11-04', '33']
						])
					],
					// No VFV close on 11-04 (a stale day): it keeps its 11-03 close.
					[
						'vfv',
						closes([
							['2026-11-02', '99'],
							['2026-11-03', '101']
						])
					]
				])
			})
		);

		expect(history.daily).toEqual([
			{ date: '2026-11-02', value: 310, cost: 300 },
			{ date: '2026-11-03', value: 522, cost: 500 },
			{ date: '2026-11-04', value: 532, cost: 500 }
		]);
	});

	it('values a USD Holding at that day’s USD/CAD and its Cost at each Transaction’s own rate', () => {
		const history = buildValueHistory(
			input({
				transactions: [
					tx({
						securityId: 'vti',
						type: 'buy',
						date: '2026-11-02',
						quantity: '10',
						price: '100',
						fxRate: '1.3'
					}),
					tx({
						securityId: 'vti',
						type: 'sell',
						date: '2026-11-04',
						quantity: '4',
						price: '110',
						fxRate: '1.4'
					})
				],
				closes: new Map([
					[
						'vti',
						closes([
							['2026-11-02', '100'],
							['2026-11-03', '105'],
							['2026-11-04', '110']
						])
					]
				]),
				// No rate stored for 11-04: the 11-03 one carries forward.
				usdCad: [
					{ date: '2026-11-02', rate: '1.3' },
					{ date: '2026-11-03', rate: '1.35' }
				]
			})
		);

		expect(history.daily).toEqual([
			{ date: '2026-11-02', value: 1300, cost: 1300 },
			{ date: '2026-11-03', value: 1417.5, cost: 1300 },
			{ date: '2026-11-04', value: 891, cost: 780 }
		]);
	});

	it('leaves a Holding out of Value until it has a close (or USD/CAD) that old, but always counts its Cost', () => {
		const history = buildValueHistory(
			input({
				transactions: [
					tx({ securityId: 'xeqt', type: 'buy', date: '2026-11-02', quantity: '1', price: '30' }),
					tx({ securityId: 'vfv', type: 'buy', date: '2026-11-02', quantity: '1', price: '100' }),
					tx({ securityId: 'vti', type: 'buy', date: '2026-11-02', quantity: '1', price: '50' })
				],
				closes: new Map([
					[
						'xeqt',
						closes([
							['2026-11-02', '30'],
							['2026-11-03', '31']
						])
					],
					['vfv', closes([['2026-11-03', '101']])],
					[
						'vti',
						closes([
							['2026-11-02', '50'],
							['2026-11-03', '51']
						])
					]
				]),
				usdCad: [{ date: '2026-11-03', rate: '1.4' }]
			})
		);

		expect(history.daily).toEqual([
			// Cost steps only on buys and sells: VFV and VTI count from the day they're bought.
			// VFV has no close and VTI no USD/CAD yet: Value leaves them out, and the point says so.
			{ date: '2026-11-02', value: 30, cost: 180, partial: true },
			{ date: '2026-11-03', value: 203.4, cost: 180 }
		]);
	});

	it('skips a date when something is held but nothing can be valued yet, never plotting 0', () => {
		const history = buildValueHistory(
			input({
				transactions: [
					tx({ securityId: 'vti', type: 'buy', date: '2026-11-02', quantity: '1', price: '50' }),
					tx({ securityId: 'vti', type: 'sell', date: '2026-11-04', quantity: '1', price: '60' })
				],
				closes: new Map([
					[
						'vti',
						closes([
							['2026-11-02', '50'],
							['2026-11-03', '51'],
							['2026-11-04', '60']
						])
					]
				]),
				usdCad: [{ date: '2026-11-03', rate: '1.4' }]
			})
		);

		// Sold out on 11-04: nothing is held, so 0 is the true value.
		expect(history.daily).toEqual([
			{ date: '2026-11-03', value: 71.4, cost: 50 },
			{ date: '2026-11-04', value: 0, cost: 0 }
		]);
	});

	it('keeps daily points for the last year and weekly ones (last trading day of each week) for all of it', () => {
		const history = buildValueHistory(
			input({
				today: '2026-12-02',
				transactions: [
					tx({ securityId: 'xeqt', type: 'buy', date: '2025-11-20', quantity: '1', price: '10' })
				],
				closes: new Map([
					[
						'xeqt',
						closes([
							['2025-11-20', '10'], // Thu
							['2025-11-21', '11'], // Fri
							['2025-12-01', '12'], // Mon, a year and a day ago
							['2025-12-02', '13'], // Tue, a year ago today
							['2025-12-05', '14'], // Fri
							['2025-12-08', '15'], // Mon
							['2025-12-14', '16'], // Sun: a week runs Monday to Sunday
							['2026-12-01', '17'], // Tue, this week so far
							['2026-12-02', '18'] // Wed
						])
					]
				])
			})
		);

		expect(history.daily.map((p) => p.date)).toEqual([
			'2025-12-02',
			'2025-12-05',
			'2025-12-08',
			'2025-12-14',
			'2026-12-01',
			'2026-12-02'
		]);
		expect(history.weekly.map((p) => [p.date, p.value])).toEqual([
			['2025-11-21', 11],
			['2025-12-05', 14],
			['2025-12-14', 16],
			['2026-12-02', 18]
		]);
	});

	it('starts at the first Transaction when its closes go back further, with nothing left out', () => {
		const history = buildValueHistory(
			input({
				transactions: [
					tx({ securityId: 'xeqt', type: 'buy', date: '2026-11-03', quantity: '1', price: '30' })
				],
				closes: new Map([
					[
						'xeqt',
						closes([
							['2026-11-02', '30'],
							['2026-11-03', '31']
						])
					]
				])
			})
		);

		expect(history.weekly.map((p) => p.date)).toEqual(['2026-11-03']);
		expect(history.daily.map((p) => p.date)).toEqual(['2026-11-03']);
		expect(history.earlierHistoryNotCharted).toBe(false);
	});

	it('starts at the first stored close when Transactions go back further, and says so', () => {
		const history = buildValueHistory(
			input({
				transactions: [
					tx({ securityId: 'xeqt', type: 'buy', date: '2019-05-01', quantity: '1', price: '20' })
				],
				closes: new Map([
					[
						'xeqt',
						closes([
							['2026-11-02', '30'],
							['2026-11-03', '31']
						])
					]
				])
			})
		);

		expect(history.weekly.map((p) => p.date)).toEqual(['2026-11-03']);
		expect(history.daily[0]).toEqual({ date: '2026-11-02', value: 30, cost: 20 });
		expect(history.earlierHistoryNotCharted).toBe(true);
	});

	it('charts nothing without Transactions or closes', () => {
		expect(buildValueHistory(input({}))).toEqual({
			daily: [],
			weekly: [],
			earlierHistoryNotCharted: false
		});
		const noCloses = buildValueHistory(
			input({
				transactions: [
					tx({ securityId: 'xeqt', type: 'buy', date: '2026-11-03', quantity: '1', price: '30' })
				]
			})
		);
		expect(noCloses).toEqual({ daily: [], weekly: [], earlierHistoryNotCharted: false });
	});

	describe('across a split', () => {
		const split = { securityId: 'xeqt', exDate: '2026-11-03', numerator: '2', denominator: '1' };
		const buyTen = tx({
			securityId: 'xeqt',
			type: 'buy',
			date: '2026-11-02',
			quantity: '10',
			price: '100'
		});

		it('values each date in its own share terms, so the ex-date is no cliff; cost is unchanged', () => {
			const history = buildValueHistory(
				input({
					transactions: [buyTen],
					closes: new Map([
						[
							'xeqt',
							closes([
								['2026-11-02', '100'],
								['2026-11-03', '51'],
								['2026-11-04', '52']
							])
						]
					]),
					splits: [split]
				})
			);

			expect(history.daily).toEqual([
				{ date: '2026-11-02', value: 1000, cost: 1000 },
				{ date: '2026-11-03', value: 1020, cost: 1000 },
				{ date: '2026-11-04', value: 1040, cost: 1000 }
			]);
		});

		it('divides a close from before the ex-date by the ratio when it stands in for a later date', () => {
			// VFV has a close on the ex-date; XEQT doesn't, so its pre-split 100 stands in as 50.
			const history = buildValueHistory(
				input({
					transactions: [
						buyTen,
						tx({ securityId: 'vfv', type: 'buy', date: '2026-11-02', quantity: '1', price: '10' })
					],
					closes: new Map([
						['xeqt', closes([['2026-11-02', '100']])],
						[
							'vfv',
							closes([
								['2026-11-02', '10'],
								['2026-11-03', '10']
							])
						]
					]),
					splits: [split]
				})
			);

			expect(history.daily.map((p) => p.value)).toEqual([1010, 1010]);
		});
	});
});
