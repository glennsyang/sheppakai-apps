import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { type ImportSnapshot, planImport } from './plan';

// The 24-row DRIP sample from a real Wealthsimple TFSA export, with its account id replaced.
const DRIP = readFileSync(new URL('./fixtures/wealthsimple-drip.csv', import.meta.url), 'utf8');
const WS_ID = 'WS0000001CAD';

const HEADER =
	'effective_date,effective_time,settlement_date,account_id,account_name,account_type,' +
	'activity_type,activity_sub_type,description,direction,symbol,name,currency,quantity,' +
	'unit_price,commission,net_cash_amount';

const SECURITIES = [
	{ id: 'sec-mfc', ticker: 'MFC', market: 'TSX', currency: 'CAD' },
	{ id: 'sec-xeqt', ticker: 'XEQT', market: 'TSX', currency: 'CAD' },
	{ id: 'sec-pow', ticker: 'POW', market: 'TSX', currency: 'CAD' },
	// Same ticker on the other market: must never catch a CAD row.
	{ id: 'sec-pow-us', ticker: 'POW', market: 'US', currency: 'USD' }
] satisfies ImportSnapshot['securities'];

const ACCOUNTS = [{ id: 'acc-tfsa', name: 'My TFSA', baseCurrency: 'CAD' as const }];

function snapshot(overrides: Partial<ImportSnapshot> = {}): ImportSnapshot {
	return {
		links: [{ externalAccountId: WS_ID, accountId: 'acc-tfsa' }],
		accounts: ACCOUNTS,
		securities: SECURITIES,
		transactions: [],
		cashTransactions: [],
		splits: [],
		trackedApartFromHoldings: [],
		maxTracked: 15,
		...overrides
	};
}

let nextId = 0;
/** A recorded Transaction: a Buy of 10 MFC at 20 in the TFSA unless told otherwise. */
function recorded(
	values: Partial<ImportSnapshot['transactions'][number]> = {}
): ImportSnapshot['transactions'][number] {
	nextId++;
	return {
		id: `t${nextId}`,
		accountId: 'acc-tfsa',
		securityId: 'sec-mfc',
		type: 'buy',
		date: '2025-01-02',
		entryOrder: nextId,
		quantity: '10',
		price: '20',
		commission: '0',
		amount: '0',
		fxRate: '1',
		...values
	};
}

/** A Buy before the export's first row of each Security, so every Dividend has a prior Buy. */
const EARLIER_BUYS = ['sec-mfc', 'sec-xeqt', 'sec-pow'].map((securityId) =>
	recorded({ securityId })
);

function plan(text: string, snap: ImportSnapshot) {
	const result = planImport(text, snap);
	if ('error' in result) throw new Error(result.error);
	return result;
}

describe('planImport', () => {
	describe('near matches', () => {
		const mfcDividend = (date: string, amount = '1.78') =>
			recorded({ type: 'dividend', date, quantity: '0', price: '0', amount });

		it('flags a row within 3 days of a recorded Transaction and skips it by default', () => {
			const [first] = plan(
				DRIP,
				snapshot({ transactions: [...EARLIER_BUYS, mfcDividend('2025-12-15')] })
			).rows;

			expect(first).toMatchObject({ status: 'near', nearDate: '2025-12-15', keep: false });
		});

		it('flags a row up to 3 days before a recorded Transaction too', () => {
			const [first] = plan(
				DRIP,
				snapshot({ transactions: [...EARLIER_BUYS, mfcDividend('2025-12-21')] })
			).rows;

			expect(first).toMatchObject({ status: 'near', nearDate: '2025-12-21' });
		});

		it('does not flag a row 4 days away, or one with another amount', () => {
			const rows = plan(
				DRIP,
				snapshot({
					transactions: [
						...EARLIER_BUYS,
						mfcDividend('2025-12-14'),
						mfcDividend('2025-12-19', '1.79')
					]
				})
			).rows;

			expect(rows[0]).toMatchObject({ status: 'new', keep: true });
		});

		it('keeps a near match the user chooses to keep', () => {
			const [first] = plan(
				DRIP,
				snapshot({
					transactions: [...EARLIER_BUYS, mfcDividend('2025-12-17')],
					decisions: [{ line: 2, keep: true, status: 'near' }]
				})
			).rows;

			expect(first).toMatchObject({ status: 'near', keep: true });
		});

		it('does not keep a near match on a choice made while it was new', () => {
			const [first] = plan(
				DRIP,
				snapshot({
					transactions: [...EARLIER_BUYS, mfcDividend('2025-12-17')],
					decisions: [{ line: 2, keep: true, status: 'new' }]
				})
			).rows;

			expect(first).toMatchObject({ status: 'near', keep: false });
		});

		it('gives a recorded Transaction to the closest row, not the first in the file', () => {
			const buy = (date: string, quantity: string, price: string) =>
				`${date},10:00:00,,WS0000001CAD,TFSA,TFSA,Trade,BUY,XEQT - Bought,LONG,XEQT,iShares,CAD,` +
				`${quantity},${price},0,-40`;
			// Both rows and the recorded Buy cost 40, each in a different quantity: no exact match.
			const csv = [HEADER, buy('2026-03-01', '2', '20'), buy('2026-03-03', '4', '10')].join('\n');
			const one = recorded({
				securityId: 'sec-xeqt',
				date: '2026-03-03',
				quantity: '1',
				price: '40'
			});

			const rows = plan(csv, snapshot({ transactions: [one] })).rows;

			expect(rows.map((r) => r.status)).toEqual(['new', 'near']);
		});

		it('prefers an exact match, and lets one recorded Transaction stand for one row', () => {
			const transactions = [...EARLIER_BUYS, mfcDividend('2025-12-18')];

			const [first] = plan(DRIP, snapshot({ transactions })).rows;

			expect(first.status).toBe('recorded');
		});
	});

	it('turns every row of the DRIP sample into a new Buy or Dividend', () => {
		const result = plan(DRIP, snapshot());

		expect(result.rows).toHaveLength(24);
		expect(result.rows.every((r) => r.status === 'new')).toBe(true);
		const types = result.rows.map((r) => (r.status === 'new' ? r.values.type : null));
		expect(types.filter((t) => t === 'dividend')).toHaveLength(12);
		expect(types.filter((t) => t === 'buy')).toHaveLength(12);
	});

	it('records a Dividend at its net cash amount, dated by the effective date', () => {
		const [first] = plan(DRIP, snapshot()).rows;

		expect(first).toMatchObject({
			status: 'new',
			values: {
				type: 'dividend',
				date: '2025-12-18',
				accountId: 'acc-tfsa',
				securityId: 'sec-mfc',
				quantity: '0',
				price: '0',
				commission: '0',
				amount: '1.78',
				withholdingTax: '0',
				fxRate: '1'
			}
		});
	});

	it('records a Buy at its quantity, unit price and commission', () => {
		const buy = plan(DRIP, snapshot()).rows[1];

		expect(buy).toMatchObject({
			status: 'new',
			values: {
				type: 'buy',
				date: '2025-12-19',
				accountId: 'acc-tfsa',
				securityId: 'sec-mfc',
				quantity: '0.0354',
				price: '50.1731',
				commission: '0',
				amount: '0',
				fxRate: '1'
			}
		});
	});

	describe('Sells, Deposits and Withdrawals', () => {
		// Anonymised from a real Wealthsimple TFSA export: Deposit, Buy, Withdrawal, two Sells and
		// a name change.
		const SELLS_CASH = readFileSync(
			new URL('./fixtures/wealthsimple-sells-cash.csv', import.meta.url),
			'utf8'
		);

		it('records a Sell at the size of its negative quantity, unit price and commission', () => {
			const sell = plan(SELLS_CASH, snapshot({ transactions: EARLIER_BUYS })).rows[3];

			expect(sell).toMatchObject({
				status: 'new',
				flag: null,
				values: {
					type: 'sell',
					date: '2026-02-10',
					accountId: 'acc-tfsa',
					securityId: 'sec-pow',
					quantity: '1',
					price: '40.32',
					commission: '0',
					amount: '0',
					fxRate: '1'
				}
			});
		});

		it('records a Deposit at its net cash amount, with no Security', () => {
			const deposit = plan(SELLS_CASH, snapshot()).rows[0];

			expect(deposit).toMatchObject({
				status: 'new',
				flag: null,
				values: {
					type: 'deposit',
					date: '2025-11-13',
					accountId: 'acc-tfsa',
					securityId: null,
					quantity: '0',
					price: '0',
					commission: '0',
					amount: '100',
					fxRate: '1'
				}
			});
		});

		it('records a Withdrawal at the size of its negative net cash amount', () => {
			const withdrawal = plan(SELLS_CASH, snapshot()).rows[2];

			expect(withdrawal).toMatchObject({
				status: 'new',
				values: { type: 'withdrawal', date: '2026-01-01', securityId: null, amount: '25.91' }
			});
		});

		it('skips a Deposit or Withdrawal whose sign disagrees with it (a reversal)', () => {
			const bounced =
				'2026-02-02,21:00:00,,WS0000001CAD,TFSA,TFSA,MoneyMovement,EFT,Deposit,,,,CAD,-100,,,-100';
			const returned =
				'2026-02-03,21:00:00,,WS0000001CAD,TFSA,TFSA,MoneyMovement,EFT,' +
				'Withdrawal (executed at 2026-02-04),,,,CAD,25,,,25';

			const rows = plan([HEADER, bounced, returned].join('\n'), snapshot()).rows;

			expect(rows.map((r) => r.status)).toEqual(['skipped', 'skipped']);
		});

		it('skips a Sell with a positive quantity rather than flipping its sign', () => {
			const row =
				'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,SELL,' +
				'XEQT - Sold 1 share,LONG,XEQT,iShares,CAD,1,40,0,40';

			const [only] = plan([HEADER, row].join('\n'), snapshot()).rows;

			expect(only.status).toBe('skipped');
		});

		it('skips a money movement of zero, which is neither a Deposit nor a Withdrawal', () => {
			const row =
				'2026-02-02,21:00:00,,WS0000001CAD,TFSA,TFSA,MoneyMovement,EFT,Withdrawal,,,,CAD,0,,,0';

			const [only] = plan([HEADER, row].join('\n'), snapshot()).rows;

			expect(only.status).toBe('skipped');
		});

		it('treats a Deposit or Withdrawal typed by hand with the same values as recorded', () => {
			const cashTransactions = [
				{
					id: 'c1',
					accountId: 'acc-tfsa',
					type: 'deposit' as const,
					date: '2025-11-13',
					amount: '100.00'
				},
				{
					id: 'c2',
					accountId: 'acc-tfsa',
					type: 'withdrawal' as const,
					date: '2026-01-01',
					amount: '25.91'
				}
			];

			const rows = plan(
				SELLS_CASH,
				snapshot({ transactions: EARLIER_BUYS, cashTransactions })
			).rows;

			expect(rows.map((r) => r.status)).toEqual([
				'recorded',
				'new',
				'recorded',
				'new',
				'new',
				'skipped'
			]);
		});

		it('offers a Deposit typed by hand 2 days off as a near match', () => {
			const cashTransactions = [
				{
					id: 'c1',
					accountId: 'acc-tfsa',
					type: 'deposit' as const,
					date: '2025-11-11',
					amount: '100'
				}
			];

			const [deposit] = plan(SELLS_CASH, snapshot({ cashTransactions })).rows;

			expect(deposit).toMatchObject({ status: 'near', nearDate: '2025-11-11', keep: false });
		});

		it('flags a CAD Deposit or Withdrawal going into a USD Account', () => {
			const accounts = [{ id: 'acc-tfsa', name: 'My TFSA', baseCurrency: 'USD' as const }];

			const rows = plan(SELLS_CASH, snapshot({ accounts, transactions: EARLIER_BUYS })).rows;

			expect(rows[0]).toMatchObject({
				status: 'new',
				flag: expect.stringMatching(/in CAD, but My TFSA holds its cash in USD/)
			});
			expect(rows[2]).toMatchObject({ flag: expect.stringMatching(/USD/) });
			// A Sell's currency is its Security's: never flagged for the Account's.
			expect(rows[3]).toMatchObject({ flag: null });
		});

		it('does not take a Withdrawal of the same amount for a Deposit', () => {
			const cashTransactions = [
				{
					id: 'c1',
					accountId: 'acc-tfsa',
					type: 'withdrawal' as const,
					date: '2025-11-13',
					amount: '100'
				}
			];

			const [deposit] = plan(SELLS_CASH, snapshot({ cashTransactions })).rows;

			expect(deposit.status).toBe('new');
		});
	});

	it('matches MFC.TO and the bare XEQT and POW to their TSX Securities', () => {
		const result = plan(DRIP, snapshot());
		const bySymbol = new Map(
			result.rows.map((r) => [r.symbol, r.status === 'new' ? r.values.securityId : null])
		);

		expect(Object.fromEntries(bySymbol)).toEqual({
			'MFC.TO': 'sec-mfc',
			XEQT: 'sec-xeqt',
			POW: 'sec-pow'
		});
	});

	it('uses a stored link and says so', () => {
		const result = plan(DRIP, snapshot());

		expect(result.accounts).toEqual([
			{ externalAccountId: WS_ID, name: 'TFSA', accountId: 'acc-tfsa', linked: true }
		]);
	});

	it('leaves rows of a Wealthsimple account with no link without an Account', () => {
		const result = plan(DRIP, snapshot({ links: [] }));

		expect(result.accounts).toEqual([
			{ externalAccountId: WS_ID, name: 'TFSA', accountId: null, linked: false }
		]);
		expect(result.rows.every((r) => r.status === 'new' && r.values.accountId === null)).toBe(true);
	});

	it('uses an Account chosen in the preview without calling it linked', () => {
		const result = plan(
			DRIP,
			snapshot({ links: [], chosen: [{ externalAccountId: WS_ID, accountId: 'acc-tfsa' }] })
		);

		expect(result.accounts).toEqual([
			{ externalAccountId: WS_ID, name: 'TFSA', accountId: 'acc-tfsa', linked: false }
		]);
		expect(result.rows.every((r) => r.status === 'new' && r.values.accountId === 'acc-tfsa')).toBe(
			true
		);
	});

	it('keeps a stored link over a different choice', () => {
		const result = plan(DRIP, snapshot({ chosen: [{ externalAccountId: WS_ID, accountId: 'x' }] }));

		expect(result.accounts[0]).toMatchObject({ accountId: 'acc-tfsa', linked: true });
	});

	it('does not ask to link an account whose rows all need a Security', () => {
		const unknown =
			'2026-02-02,10:00:00,2026-02-03,WS0000002CAD,RRSP,RRSP,Trade,BUY,' +
			'ZZZ.TO - Bought,LONG,ZZZ.TO,Unknown Co,CAD,1,10,0,-10';

		const result = plan([DRIP, unknown].join('\n'), snapshot());

		expect(result.accounts.map((a) => a.externalAccountId)).toEqual([WS_ID]);
	});

	it('does not ask to link an account whose rows are all skipped', () => {
		const deposit =
			'2026-02-02,10:00:00,,WS0000002CAD,Cash,Cash,Deposit,-,Contribution,,,,CAD,,,,100';

		const result = plan([DRIP, deposit].join('\n'), snapshot());

		expect(result.accounts.map((a) => a.externalAccountId)).toEqual([WS_ID]);
	});

	it('skips a negative Dividend rather than flipping its sign', () => {
		const reversal =
			'2026-02-02,21:00:00,,WS0000001CAD,TFSA,TFSA,Dividend,-,' +
			'"XEQT - Dividend reversal",,XEQT,iShares,CAD,-1.85,,,-1.85';

		const [only] = plan([HEADER, reversal].join('\n'), snapshot()).rows;

		expect(only.status).toBe('skipped');
	});

	it('skips a Buy with a negative quantity', () => {
		const row =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,BUY,' +
			'XEQT - Bought,LONG,XEQT,iShares,CAD,-1,40,0,-40';

		const [only] = plan([HEADER, row].join('\n'), snapshot()).rows;

		expect(only.status).toBe('skipped');
	});

	it('ignores a link to an Account that is not the user’s', () => {
		const result = plan(
			DRIP,
			snapshot({ links: [{ externalAccountId: WS_ID, accountId: 'someone-elses' }] })
		);

		expect(result.accounts[0].accountId).toBeNull();
	});

	it('skips every row on a second import of the same export', () => {
		const first = plan(DRIP, snapshot());
		const imported = first.rows.flatMap((r) => {
			if (r.status !== 'new') return [];
			const { accountId, securityId, type } = r.values;
			if (accountId === null || securityId === null) return [];
			if (type !== 'buy' && type !== 'sell' && type !== 'dividend') return [];
			return [recorded({ ...r.values, accountId, securityId, type })];
		});

		const second = plan(DRIP, snapshot({ transactions: [...EARLIER_BUYS, ...imported] }));

		expect(second.rows.every((r) => r.status === 'recorded')).toBe(true);
	});

	it('treats a Transaction typed by hand with the same values as already recorded', () => {
		const handTyped = recorded({
			securityId: 'sec-pow',
			date: '2026-01-30',
			quantity: '0.02720',
			price: '68.5091',
			commission: '0.00'
		});

		const rows = plan(DRIP, snapshot({ transactions: [handTyped] })).rows;

		expect(rows.filter((r) => r.status === 'recorded').map((r) => r.line)).toEqual([7]);
	});

	it('does not count one in another Account, on another date or of another amount as recorded', () => {
		const base = {
			type: 'dividend' as const,
			date: '2025-12-18',
			quantity: '0',
			price: '0',
			amount: '1.78'
		};
		const transactions = [
			...EARLIER_BUYS,
			recorded({ accountId: 'acc-other' }),
			recorded({ ...base, accountId: 'acc-other' }),
			recorded({ ...base, date: '2025-12-19' }),
			recorded({ ...base, amount: '1.79' })
		];

		const rows = plan(DRIP, snapshot({ transactions })).rows;

		expect(rows.some((r) => r.status === 'recorded')).toBe(false);
	});

	it('lets one recorded Transaction stand for only one of two identical rows', () => {
		const row =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,BUY,' +
			'XEQT - Bought,LONG,XEQT,iShares,CAD,1,40,0,-40';
		const one = recorded({
			securityId: 'sec-xeqt',
			date: '2026-02-02',
			quantity: '1',
			price: '40'
		});

		const rows = plan([HEADER, row, row].join('\n'), snapshot({ transactions: [one] })).rows;

		expect(rows.map((r) => r.status)).toEqual(['recorded', 'new']);
	});

	describe('rule flags', () => {
		const xeqtBuy =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,BUY,' +
			'XEQT - Bought,LONG,XEQT,iShares,CAD,1,40,0,-40';
		const xeqtDividend =
			'2026-02-20,21:00:00,,WS0000001CAD,TFSA,TFSA,Dividend,-,' +
			'XEQT - Dividend,,XEQT,iShares,CAD,,,,0.25';
		const flags = (result: ReturnType<typeof plan>) =>
			result.rows.map((r) => (r.status === 'new' || r.status === 'near' ? r.flag : r.status));

		it('passes a Dividend after a Buy in the same import', () => {
			const result = plan([HEADER, xeqtBuy, xeqtDividend].join('\n'), snapshot());

			expect(flags(result)).toEqual([null, null]);
		});

		it('flags a Dividend with no Buy on or before its date, with the reason', () => {
			const result = plan(DRIP, snapshot());

			// MFC's first Dividend (2025-12-18) comes a day before its first reinvestment Buy.
			expect(flags(result)[0]).toMatch(/no buy of MFC in My TFSA/);
			expect(flags(result)[1]).toBeNull();
		});

		it('flags a Dividend once the user skips the Buy before it', () => {
			const result = plan(
				[HEADER, xeqtBuy, xeqtDividend].join('\n'),
				snapshot({ decisions: [{ line: 2, keep: false, status: 'new' }] })
			);

			expect(result.rows[0]).toMatchObject({ keep: false, flag: null });
			expect(flags(result)[1]).toMatch(/no buy of XEQT/);
		});

		it('flags a Buy that starts tracking one Security too many', () => {
			const result = plan(
				[HEADER, xeqtBuy, xeqtDividend].join('\n'),
				snapshot({
					transactions: [recorded()],
					trackedApartFromHoldings: ['sec-pow'],
					maxTracked: 2
				})
			);

			expect(flags(result)[0]).toMatch(/already track 2 securities/);
			// Its Dividend then has no Buy to follow.
			expect(flags(result)[1]).toMatch(/no buy of XEQT/);
		});

		it('does not flag a row the user skips', () => {
			const result = plan(
				[HEADER, xeqtBuy].join('\n'),
				snapshot({
					transactions: [recorded()],
					trackedApartFromHoldings: ['sec-pow'],
					maxTracked: 2,
					decisions: [{ line: 2, keep: false, status: 'new' }]
				})
			);

			expect(flags(result)).toEqual([null]);
		});

		it('passes a Buy of a Security already tracked, even at the cap', () => {
			const result = plan(
				[HEADER, xeqtBuy].join('\n'),
				snapshot({
					transactions: [recorded()],
					trackedApartFromHoldings: ['sec-xeqt'],
					maxTracked: 2
				})
			);

			expect(flags(result)).toEqual([null]);
		});
	});

	describe('a symbol with no matching Security', () => {
		const zzzBuy =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,BUY,' +
			'"ZZZ.TO - Unknown Co: Bought 1 share",LONG,ZZZ.TO,Unknown Co,CAD,1,10,0,-10';
		const zzzDividend =
			'2026-02-20,21:00:00,,WS0000001CAD,TFSA,TFSA,Dividend,-,' +
			'"ZZZ.TO - Unknown Co: Dividend",,ZZZ.TO,Unknown Co,CAD,,,,0.25';
		const ZZZ = [HEADER, zzzBuy, zzzDividend].join('\n');
		const cdr = { id: 'sec-zzz-cdr', ticker: 'ZZZ.CDR', market: 'TSX', currency: 'CAD' } as const;

		it('needs a Security, with its description and why', () => {
			const [buy] = plan(ZZZ, snapshot()).rows;

			expect(buy).toMatchObject({
				status: 'needsSecurity',
				symbol: 'ZZZ.TO',
				description: 'ZZZ.TO - Unknown Co: Bought 1 share'
			});
			expect(buy.status === 'needsSecurity' && buy.reason).toMatch(/ZZZ on TSX/);
		});

		it('applies a picked Security to every row with that symbol', () => {
			const result = plan(
				ZZZ,
				snapshot({
					securities: [...SECURITIES, cdr],
					securityChoices: [{ symbol: 'ZZZ.TO', securityId: 'sec-zzz-cdr' }]
				})
			);

			expect(result.rows.map((r) => (r.status === 'new' ? r.values.securityId : r.status))).toEqual(
				['sec-zzz-cdr', 'sec-zzz-cdr']
			);
			expect(result.picks).toEqual([{ symbol: 'ZZZ.TO', securityId: 'sec-zzz-cdr' }]);
		});

		it('refuses a picked Security priced in another currency', () => {
			const usd = { id: 'sec-zzz-us', ticker: 'ZZZ', market: 'US', currency: 'USD' } as const;

			const result = plan(
				ZZZ,
				snapshot({
					securities: [...SECURITIES, usd],
					securityChoices: [{ symbol: 'ZZZ.TO', securityId: 'sec-zzz-us' }]
				})
			);

			const [buy] = result.rows;
			expect(buy.status).toBe('needsSecurity');
			expect(buy.status === 'needsSecurity' && buy.reason).toMatch(/USD/);
			expect(result.picks).toEqual([]);
		});

		it('ignores a pick for a symbol that already matches a Security', () => {
			const result = plan(
				DRIP,
				snapshot({
					securities: [...SECURITIES, cdr],
					securityChoices: [{ symbol: 'XEQT', securityId: 'sec-zzz-cdr' }]
				})
			);

			expect(result.rows.some((r) => r.status === 'new' && r.values.securityId === cdr.id)).toBe(
				false
			);
		});
	});

	it('skips a row type it does not understand, with its description', () => {
		const nameChange =
			'2023-10-01,21:00:00,,WS0000001CAD,TFSA,TFSA,LegacyCorporateAction,NAME_CHANGE,' +
			'AIDX - Distribution of 4.0000 shares,LONG,AIDX,Healwell,,4,,,';
		const deposit =
			'2026-02-02,10:00:00,,WS0000001CAD,TFSA,TFSA,Deposit,-,Contribution,,,,CAD,,,,100';

		const rows = plan([HEADER, nameChange, deposit].join('\n'), snapshot()).rows;

		expect(rows.map((r) => [r.status, r.description])).toEqual([
			['skipped', 'AIDX - Distribution of 4.0000 shares'],
			['skipped', 'Contribution']
		]);
	});

	it('skips a USD row for now', () => {
		const row =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,BUY,' +
			'POW - Bought,LONG,POW,Power,USD,1,10,0,-10';

		const [only] = plan([HEADER, row].join('\n'), snapshot()).rows;

		expect(only.status).toBe('skipped');
	});

	it('refuses a file that is not a Wealthsimple activity export', () => {
		expect(planImport('date,amount\n2026-01-01,5', snapshot())).toEqual({
			error: expect.stringMatching(/Wealthsimple activity export/)
		});
	});

	it('refuses an export with no rows', () => {
		expect(planImport(HEADER, snapshot())).toEqual({
			error: expect.stringMatching(/no activity/)
		});
	});
});
