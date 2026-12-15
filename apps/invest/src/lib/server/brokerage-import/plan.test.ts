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

const ACCOUNTS = [{ id: 'acc-tfsa', name: 'My TFSA' }];

function snapshot(overrides: Partial<ImportSnapshot> = {}): ImportSnapshot {
	return {
		links: [{ externalAccountId: WS_ID, accountId: 'acc-tfsa' }],
		accounts: ACCOUNTS,
		securities: SECURITIES,
		transactions: [],
		...overrides
	};
}

function plan(text: string, snap: ImportSnapshot) {
	const result = planImport(text, snap);
	if ('error' in result) throw new Error(result.error);
	return result;
}

describe('planImport', () => {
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
		const recorded = first.rows.flatMap((r) =>
			r.status === 'new' && r.values.accountId !== null
				? [{ ...r.values, accountId: r.values.accountId }]
				: []
		);

		const second = plan(DRIP, snapshot({ transactions: recorded }));

		expect(second.rows.every((r) => r.status === 'recorded')).toBe(true);
	});

	it('treats a Transaction typed by hand with the same values as already recorded', () => {
		const handTyped = {
			accountId: 'acc-tfsa',
			securityId: 'sec-pow',
			type: 'buy' as const,
			date: '2026-01-30',
			quantity: '0.02720',
			price: '68.5091',
			commission: '0.00',
			amount: '0'
		};

		const rows = plan(DRIP, snapshot({ transactions: [handTyped] })).rows;

		expect(rows.filter((r) => r.status === 'recorded').map((r) => r.line)).toEqual([7]);
	});

	it('does not count a recorded Transaction in another Account, or a near miss, as a duplicate', () => {
		const base = {
			accountId: 'acc-tfsa',
			securityId: 'sec-mfc',
			type: 'dividend' as const,
			date: '2025-12-18',
			quantity: '0',
			price: '0',
			commission: '0',
			amount: '1.78'
		};
		const transactions = [
			{ ...base, accountId: 'acc-other' },
			{ ...base, date: '2025-12-19' },
			{ ...base, amount: '1.79' }
		];

		const rows = plan(DRIP, snapshot({ transactions })).rows;

		expect(rows.some((r) => r.status === 'recorded')).toBe(false);
	});

	it('lets one recorded Transaction stand for only one of two identical rows', () => {
		const row =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,BUY,' +
			'XEQT - Bought,LONG,XEQT,iShares,CAD,1,40,0,-40';
		const recorded = {
			accountId: 'acc-tfsa',
			securityId: 'sec-xeqt',
			type: 'buy' as const,
			date: '2026-02-02',
			quantity: '1',
			price: '40',
			commission: '0',
			amount: '0'
		};

		const rows = plan([HEADER, row, row].join('\n'), snapshot({ transactions: [recorded] })).rows;

		expect(rows.map((r) => r.status)).toEqual(['recorded', 'new']);
	});

	it('skips a row with no matching Security, with its description', () => {
		const row =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,BUY,' +
			'"ZZZ.TO - Unknown Co: Bought 1 share",LONG,ZZZ.TO,Unknown Co,CAD,1,10,0,-10';

		const [only] = plan([HEADER, row].join('\n'), snapshot()).rows;

		expect(only).toMatchObject({
			status: 'skipped',
			symbol: 'ZZZ.TO',
			description: 'ZZZ.TO - Unknown Co: Bought 1 share'
		});
		expect(only.status === 'skipped' && only.reason).toMatch(/ZZZ on TSX/);
	});

	it('skips a row type it does not understand, with its description', () => {
		const sell =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,SELL,' +
			'XEQT - Sold 1 share,SHORT,XEQT,iShares,CAD,1,40,0,40';
		const deposit =
			'2026-02-02,10:00:00,,WS0000001CAD,TFSA,TFSA,Deposit,-,Contribution,,,,CAD,,,,100';

		const rows = plan([HEADER, sell, deposit].join('\n'), snapshot()).rows;

		expect(rows.map((r) => [r.status, r.description])).toEqual([
			['skipped', 'XEQT - Sold 1 share'],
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
