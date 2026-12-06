import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import type { Security } from '#lib/securities.js';
import { alertQueries, priceQueries } from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { writeAlert } from './alerts';
import { securityPageForUser } from './security-page';
import { writeWatch } from './watchlist';

type TestDb = ReturnType<typeof createTestDb>;

const TODAY = '2026-12-04';
const SHOP: Security = {
	id: 'sec-shop',
	ticker: 'SHOP',
	market: 'TSX',
	name: 'Shopify Inc',
	type: 'stock',
	currency: 'CAD',
	isin: null
};

function db(): TestDb {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set in beforeEach
	return state.db as TestDb;
}

function split(
	exDate: string,
	numerator: string,
	denominator: string,
	status = 'applied',
	securityId = SHOP.id
) {
	db()
		.insert(schema.securitySplit)
		.values({
			securityId,
			exDate,
			numerator,
			denominator,
			source: 'user',
			status: status as 'applied'
		})
		.run();
}

const OTHER: Security = { ...SHOP, id: 'sec-other', ticker: 'OTHR' };
const ACCOUNT = 'acct-tfsa';
let order = 0;
type Tx = Partial<typeof schema.investmentTransaction.$inferInsert>;
function transaction(values: Tx & Pick<Tx, 'type' | 'date'>) {
	order += 1;
	db()
		.insert(schema.investmentTransaction)
		.values({
			userId: TEST_USER.id,
			accountId: ACCOUNT,
			securityId: SHOP.id,
			entryOrder: order,
			quantity: '0',
			price: '0',
			fxRate: '1',
			...values
		} as typeof schema.investmentTransaction.$inferInsert)
		.run();
}

function alert(
	price: string,
	priceDate: string,
	direction: 'at_or_above' | 'at_or_below' = 'at_or_above',
	securityId = SHOP.id
) {
	const result = writeAlert(
		TEST_USER.id,
		{ kind: 'create', values: { securityId, direction, price, priceDate } },
		{ maxTracked: 6, today: priceDate }
	);
	if (!result.ok || !result.alertId) throw new Error('alert not created');
	return result.alertId;
}

beforeEach(() => {
	state.db = createTestDb();
	db().insert(schema.security).values([SHOP, OTHER]).run();
	db()
		.insert(schema.investmentAccount)
		.values({ id: ACCOUNT, userId: TEST_USER.id, name: 'TFSA', type: 'tfsa', baseCurrency: 'CAD' })
		.run();
});

describe('securityPageForUser', () => {
	it('answers null for an unknown security', async () => {
		expect(await securityPageForUser(TEST_USER.id, 'nope', TODAY)).toBeNull();
	});

	it('charts the closes in today’s share terms and quotes the two newest', async () => {
		priceQueries.upsertCloses(SHOP.id, [
			{ date: '2026-12-01', close: '200' },
			{ date: '2026-12-02', close: '210' },
			{ date: '2026-12-03', close: '100' }
		]);
		// 2-for-1 on 12-03: the two earlier closes halve.
		split('2026-12-03', '2', '1');

		const page = await securityPageForUser(TEST_USER.id, SHOP.id, TODAY);

		expect(page?.security.ticker).toBe('SHOP');
		expect(page?.chart.daily).toEqual([
			{ date: '2026-12-01', close: 100 },
			{ date: '2026-12-02', close: 105 },
			{ date: '2026-12-03', close: 100 }
		]);
		expect(page?.latestClose).toEqual({
			date: '2026-12-03',
			close: '100',
			change: '-5',
			changePct: expect.stringMatching(/^-0\.0476/)
		});
	});

	it('has no latestClose and an empty chart before the first close', async () => {
		const page = await securityPageForUser(TEST_USER.id, SHOP.id, TODAY);

		expect(page?.latestClose).toBeNull();
		expect(page?.chart.daily).toEqual([]);
	});

	it('draws the target and each armed alert as lines, and buys and sells as markers', async () => {
		// Set before the 2-for-1 on 12-03, so every price halves except the sell on the ex-date.
		writeWatch(
			TEST_USER.id,
			{
				kind: 'create',
				values: { securityId: SHOP.id, targetPrice: '180', note: '', alsoAlert: false }
			},
			{ maxTracked: 6, today: '2026-12-02' }
		);
		alert('220', '2026-12-01');
		const fired = alert('150', '2026-12-01', 'at_or_below');
		alertQueries.fire(db(), fired, {
			firedDate: '2026-12-02',
			firedClose: '150',
			firedAt: new Date()
		});
		transaction({ type: 'buy', date: '2026-12-01', quantity: '10', price: '190' });
		transaction({ type: 'dividend', date: '2026-12-02', amount: '5' });
		transaction({ type: 'sell', date: '2026-12-03', quantity: '4', price: '102' });
		split('2026-12-03', '2', '1');

		const page = await securityPageForUser(TEST_USER.id, SHOP.id, TODAY);

		expect(page?.lines).toEqual([
			{ kind: 'target', price: 90 },
			{ kind: 'alert', direction: 'at_or_above', price: 110 }
		]);
		expect(page?.markers).toEqual([
			{ date: '2026-12-01', type: 'buy', quantity: '10', price: 95 },
			{ date: '2026-12-03', type: 'sell', quantity: '4', price: 102 }
		]);
	});

	it('lists only this security’s holdings, transactions, splits, alerts and watchlist entry', async () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '120' }]);
		priceQueries.upsertCloses(OTHER.id, [{ date: '2026-12-03', close: '50' }]);
		transaction({ type: 'buy', date: '2026-11-01', quantity: '10', price: '100' });
		transaction({ type: 'sell', date: '2026-11-15', quantity: '4', price: '110' });
		transaction({
			type: 'buy',
			date: '2026-11-02',
			quantity: '1',
			price: '50',
			securityId: OTHER.id
		});
		split('2027-01-10', '3', '2', 'pending');
		split('2026-06-01', '5', '1', 'dismissed');
		split('2026-06-01', '2', '1', 'pending', OTHER.id);
		alert('150', TODAY);
		alert('40', TODAY, 'at_or_below', OTHER.id);

		const page = await securityPageForUser(TEST_USER.id, SHOP.id, TODAY);

		expect(page?.holdings).toMatchObject([
			{ accountName: 'TFSA', quantity: '6', valueCad: '720', costNative: '600' }
		]);
		expect(page?.transactions).toMatchObject([
			{ type: 'sell', date: '2026-11-15', realizedNative: '40' },
			{ type: 'buy', date: '2026-11-01', realizedNative: null }
		]);
		expect(page?.splits).toMatchObject([{ exDate: '2027-01-10', status: 'pending' }]);
		expect(page?.alerts).toMatchObject([{ price: '150', state: 'armed' }]);
		expect(page?.watch).toBeNull();
	});

	it('works for a watched-only security', async () => {
		writeWatch(
			TEST_USER.id,
			{
				kind: 'create',
				values: { securityId: SHOP.id, targetPrice: '', note: 'Wait', alsoAlert: false }
			},
			{ maxTracked: 6, today: TODAY }
		);

		const page = await securityPageForUser(TEST_USER.id, SHOP.id, TODAY);

		expect(page).toMatchObject({ holdings: [], transactions: [], alerts: [], lines: [] });
		expect(page?.watch).toMatchObject({ note: 'Wait', addedDate: TODAY });
	});

	it('works for an alert-only security', async () => {
		alert('150', TODAY, 'at_or_below');

		const page = await securityPageForUser(TEST_USER.id, SHOP.id, TODAY);

		expect(page).toMatchObject({ holdings: [], transactions: [], watch: null, markers: [] });
		expect(page?.alerts).toMatchObject([{ direction: 'at_or_below', state: 'armed' }]);
		expect(page?.lines).toEqual([{ kind: 'alert', direction: 'at_or_below', price: 150 }]);
	});
});
