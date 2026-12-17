import { readFileSync } from 'node:fs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import { brokerageAccountLinkQueries } from '#lib/server/db/queries/index.js';
import { investmentAccount, investmentTransaction, security } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { cashByAccountForUser } from '#lib/server/holdings/index.js';
import { writeTransaction } from '#lib/server/transactions.js';

import { confirmImport, previewImport } from './index';

type TestDb = ReturnType<typeof createTestDb>;
const db = () => state.db as TestDb;

const DRIP = readFileSync(new URL('./fixtures/wealthsimple-drip.csv', import.meta.url), 'utf8');
// Deposit 100, Buy 2 POW, Withdrawal 25.91, Sells of 1 POW and 2 MFC, and a name change.
const SELLS_CASH = readFileSync(
	new URL('./fixtures/wealthsimple-sells-cash.csv', import.meta.url),
	'utf8'
);
const WS_ID = 'WS0000001CAD';
const LINK = [{ externalAccountId: WS_ID, accountId: 'acc-tfsa' }];
const LINKED = { links: LINK, securities: [], decisions: [] };
const NONE = { links: [], securities: [], decisions: [] };
const OPTIONS = { maxTracked: 15 };

function seed() {
	db()
		.insert(investmentAccount)
		.values({
			id: 'acc-tfsa',
			userId: TEST_USER.id,
			name: 'TFSA',
			type: 'tfsa',
			baseCurrency: 'CAD'
		})
		.run();
	for (const ticker of ['MFC', 'XEQT', 'POW']) {
		db()
			.insert(security)
			.values({
				id: `sec-${ticker}`,
				ticker,
				market: 'TSX',
				name: ticker,
				type: 'stock',
				currency: 'CAD'
			})
			.run();
	}
}

/** A Buy typed by hand before the export's first row, so each Dividend has a prior Buy. */
function buyBefore(ticker: string, date = '2025-01-02') {
	db()
		.insert(investmentTransaction)
		.values({
			userId: TEST_USER.id,
			accountId: 'acc-tfsa',
			securityId: `sec-${ticker}`,
			type: 'buy',
			date,
			entryOrder: 1,
			quantity: '10',
			price: '20',
			fxRate: '1'
		})
		.run();
}

const transactionCount = () => db().select().from(investmentTransaction).all().length;

beforeEach(() => {
	state.db = createTestDb();
	seed();
});

describe('confirmImport', () => {
	it('adds every Buy and Dividend of the DRIP sample and remembers the link', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));

		const result = confirmImport(TEST_USER.id, DRIP, LINKED, OPTIONS);

		expect(result).toEqual({ ok: true, added: 24, recorded: 0, skipped: 0 });
		expect(transactionCount()).toBe(3 + 24);
		expect(brokerageAccountLinkQueries.listForUser(db(), TEST_USER.id, 'wealthsimple')).toEqual(
			LINK
		);
	});

	it('adds nothing when the same export is imported twice', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));
		confirmImport(TEST_USER.id, DRIP, LINKED, OPTIONS);

		// The second time, the stored link is used: no link is chosen.
		const second = confirmImport(TEST_USER.id, DRIP, NONE, OPTIONS);

		expect(second).toEqual({ ok: true, added: 0, recorded: 24, skipped: 0 });
		expect(transactionCount()).toBe(3 + 24);
	});

	it('saves nothing when one row breaks a guard', () => {
		// No POW Buy before its first Dividend (2026-01-29): that Dividend has no prior Buy.
		buyBefore('MFC');
		buyBefore('XEQT');

		const result = confirmImport(TEST_USER.id, DRIP, LINKED, OPTIONS);

		expect(result).toMatchObject({ ok: false, status: 409, text: expect.stringMatching(/POW/) });
		expect(transactionCount()).toBe(2);
		expect(brokerageAccountLinkQueries.listForUser(db(), TEST_USER.id, 'wealthsimple')).toEqual([]);
	});

	it('saves nothing when it would start tracking one Security too many', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));
		// Sold out of XEQT before the export, so its reinvestment Buys track it again.
		db()
			.insert(investmentTransaction)
			.values({
				userId: TEST_USER.id,
				accountId: 'acc-tfsa',
				securityId: 'sec-XEQT',
				type: 'sell',
				date: '2025-06-01',
				entryOrder: 2,
				quantity: '10',
				price: '25',
				fxRate: '1'
			})
			.run();

		const result = confirmImport(TEST_USER.id, DRIP, LINKED, { maxTracked: 2 });

		expect(result).toMatchObject({ ok: false, status: 409 });
		expect(transactionCount()).toBe(4);
	});

	it('imports without linking an account that has nothing to import', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));
		const deposit =
			'2026-02-02,10:00:00,,WS0000002CAD,Cash,Cash,Deposit,-,Contribution,,,,CAD,,,,100';

		const result = confirmImport(TEST_USER.id, [DRIP, deposit].join('\n'), LINKED, OPTIONS);

		expect(result).toEqual({ ok: true, added: 24, recorded: 0, skipped: 1 });
		expect(brokerageAccountLinkQueries.listForUser(db(), TEST_USER.id, 'wealthsimple')).toEqual(
			LINK
		);
	});

	it('imports once the row breaking a rule is skipped', () => {
		// POW's first Dividend (line 6) has no prior Buy; the user skips it.
		buyBefore('MFC');
		buyBefore('XEQT');

		const result = confirmImport(
			TEST_USER.id,
			DRIP,
			{ ...LINKED, decisions: [{ line: 6, keep: false, status: 'new' as const }] },
			OPTIONS
		);

		expect(result).toEqual({ ok: true, added: 23, recorded: 0, skipped: 1 });
		expect(transactionCount()).toBe(2 + 23);
	});

	it('skips a near match unless the user keeps it', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));
		// MFC's 1.78 Dividend typed by hand two days before the export's.
		db()
			.insert(investmentTransaction)
			.values({
				userId: TEST_USER.id,
				accountId: 'acc-tfsa',
				securityId: 'sec-MFC',
				type: 'dividend',
				date: '2025-12-16',
				entryOrder: 2,
				quantity: '0',
				price: '0',
				amount: '1.78',
				fxRate: '1'
			})
			.run();

		const skipped = previewImport(TEST_USER.id, DRIP, LINKED, OPTIONS);
		expect('rows' in skipped && skipped.rows[0]).toMatchObject({ status: 'near', keep: false });

		const kept = confirmImport(
			TEST_USER.id,
			DRIP,
			{ ...LINKED, decisions: [{ line: 2, keep: true, status: 'near' as const }] },
			OPTIONS
		);
		expect(kept).toEqual({ ok: true, added: 24, recorded: 0, skipped: 0 });
	});

	it('imports the rows of an unknown symbol into the Security picked for it', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));
		db()
			.insert(security)
			.values({
				id: 'sec-ZZZC',
				ticker: 'ZZZC',
				market: 'TSX',
				name: 'Unknown Co CDR',
				type: 'stock',
				currency: 'CAD'
			})
			.run();
		const zzz =
			'2026-02-02,10:00:00,2026-02-03,WS0000001CAD,TFSA,TFSA,Trade,BUY,' +
			'"ZZZ.TO - Unknown Co: Bought 1 share",LONG,ZZZ.TO,Unknown Co,CAD,1,10,0,-10';
		const csv = [DRIP, zzz].join('\n');

		const unpicked = confirmImport(TEST_USER.id, csv, LINKED, OPTIONS);
		expect(unpicked).toMatchObject({ ok: true, added: 24, skipped: 1 });

		const picked = confirmImport(
			TEST_USER.id,
			csv,
			{ ...LINKED, securities: [{ symbol: 'ZZZ.TO', securityId: 'sec-ZZZC' }] },
			OPTIONS
		);
		expect(picked).toMatchObject({ ok: true, added: 1, recorded: 24 });
		const zzzRows = db()
			.select()
			.from(investmentTransaction)
			.all()
			.filter((t) => t.securityId === 'sec-ZZZC');
		expect(zzzRows).toHaveLength(1);
	});

	it('refuses while a Wealthsimple account has no link', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));

		const result = confirmImport(TEST_USER.id, DRIP, NONE, OPTIONS);

		expect(result).toMatchObject({ ok: false, status: 409, text: expect.stringMatching(/TFSA/) });
		expect(transactionCount()).toBe(3);
	});

	it('refuses a link to an Account that is not the user’s', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));

		const result = confirmImport(
			TEST_USER.id,
			DRIP,
			{ ...NONE, links: [{ externalAccountId: WS_ID, accountId: 'nope' }] },
			OPTIONS
		);

		expect(result).toMatchObject({ ok: false });
		expect(transactionCount()).toBe(3);
	});
});

describe('confirmImport: Sells, Deposits and Withdrawals', () => {
	const tfsaRows = () =>
		db()
			.select()
			.from(investmentTransaction)
			.all()
			.filter((t) => t.date >= '2025-11-01')
			.map(({ type, securityId, quantity, price, amount }) => ({
				type,
				securityId,
				quantity,
				price,
				amount
			}));

	it('adds the Sells, the Deposit and the Withdrawal, and skips the name change', () => {
		buyBefore('MFC');

		const result = confirmImport(TEST_USER.id, SELLS_CASH, LINKED, OPTIONS);

		expect(result).toEqual({ ok: true, added: 5, recorded: 0, skipped: 1 });
		expect(tfsaRows()).toEqual(
			expect.arrayContaining([
				{ type: 'deposit', securityId: null, quantity: '0', price: '0', amount: '100' },
				{ type: 'withdrawal', securityId: null, quantity: '0', price: '0', amount: '25.91' },
				{ type: 'sell', securityId: 'sec-POW', quantity: '1', price: '40.32', amount: '0' },
				{ type: 'sell', securityId: 'sec-MFC', quantity: '2', price: '45.1', amount: '0' }
			])
		);
	});

	it('adds nothing when the same export is imported twice', () => {
		buyBefore('MFC');
		confirmImport(TEST_USER.id, SELLS_CASH, LINKED, OPTIONS);

		const second = confirmImport(TEST_USER.id, SELLS_CASH, NONE, OPTIONS);

		expect(second).toEqual({ ok: true, added: 0, recorded: 5, skipped: 1 });
		expect(transactionCount()).toBe(1 + 5);
	});

	it('saves nothing when a Sell takes a Holding below zero', () => {
		// No MFC held before the export: its Sell of 2 has nothing to sell.
		const result = confirmImport(TEST_USER.id, SELLS_CASH, LINKED, OPTIONS);

		expect(result).toMatchObject({ ok: false, status: 409, text: expect.stringMatching(/MFC/) });
		expect(transactionCount()).toBe(0);
	});

	it('saves nothing when a Deposit would go into a USD Account', () => {
		buyBefore('MFC');
		db().update(investmentAccount).set({ baseCurrency: 'USD' }).run();

		const result = confirmImport(TEST_USER.id, SELLS_CASH, LINKED, OPTIONS);

		expect(result).toMatchObject({ ok: false, status: 409, text: expect.stringMatching(/USD/) });
		expect(transactionCount()).toBe(1);
	});

	it('moves Cash by each Deposit, Buy, Withdrawal and Sell dated from the cash start', () => {
		buyBefore('MFC');
		db().update(investmentAccount).set({ cashStartDate: '2025-06-01', cashStartAmount: '0' }).run();

		confirmImport(TEST_USER.id, SELLS_CASH, LINKED, OPTIONS);

		// 100 − 65 − 25.91 + 40.32 + 90.20
		expect(cashByAccountForUser(TEST_USER.id)[0].cash).toBe('139.61');
	});

	it('stores an imported Deposit just as one added by hand', () => {
		const deposit = SELLS_CASH.split('\n').slice(0, 2).join('\n');
		const handAdded = writeTransaction(
			TEST_USER.id,
			{
				kind: 'create',
				values: {
					type: 'deposit',
					date: '2025-11-13',
					accountId: 'acc-tfsa',
					amount: '100',
					note: ''
				}
			},
			OPTIONS
		);
		expect(handAdded).toMatchObject({ ok: true });
		// Recorded already, so imported under another Wealthsimple account into a second Account.
		db()
			.insert(investmentAccount)
			.values({
				id: 'acc-two',
				userId: TEST_USER.id,
				name: 'Two',
				type: 'tfsa',
				baseCurrency: 'CAD'
			})
			.run();

		confirmImport(
			TEST_USER.id,
			deposit,
			{ ...NONE, links: [{ externalAccountId: WS_ID, accountId: 'acc-two' }] },
			OPTIONS
		);

		const [byHand, imported] = db()
			.select()
			.from(investmentTransaction)
			.all()
			.map(
				({
					id: _id,
					entryOrder: _order,
					accountId: _account,
					createdAt: _c,
					updatedAt: _u,
					...rest
				}) => rest
			);
		expect(imported).toEqual(byHand);
	});
});

describe('previewImport', () => {
	it('shows rows already recorded after an import', () => {
		['MFC', 'XEQT', 'POW'].forEach((t) => buyBefore(t));
		confirmImport(TEST_USER.id, DRIP, LINKED, OPTIONS);

		const preview = previewImport(TEST_USER.id, DRIP, NONE, OPTIONS);

		expect('rows' in preview && preview.rows.every((r) => r.status === 'recorded')).toBe(true);
	});
});
