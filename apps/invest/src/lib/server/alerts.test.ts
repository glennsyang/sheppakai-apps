import { beforeEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import type { Security } from '#lib/securities.js';
import { alertQueries, priceQueries } from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { writeAlert } from './alerts';
import { trackedSecurities } from './tracked-securities';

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
const others: Security[] = ['A', 'B', 'C'].map((t) => ({ ...SHOP, id: `sec-${t}`, ticker: t }));

function db(): TestDb {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set in beforeEach
	return state.db as TestDb;
}

const create = (
	values: { securityId: string; direction: 'at_or_above' | 'at_or_below'; price: string },
	maxTracked = 6
) => writeAlert(TEST_USER.id, { kind: 'create', values }, { maxTracked, today: TODAY });

beforeEach(() => {
	state.db = createTestDb();
	db()
		.insert(schema.security)
		.values([SHOP, ...others])
		.run();
});

describe('writeAlert', () => {
	it('arms an alert and makes its security tracked', () => {
		const result = create({ securityId: SHOP.id, direction: 'at_or_above', price: '200' });

		expect(result).toEqual({ ok: true, met: null, id: expect.any(String) });
		expect(alertQueries.listForUser(TEST_USER.id)).toMatchObject([
			{ ticker: 'SHOP', direction: 'at_or_above', price: '200', state: 'armed' }
		]);
		expect(trackedSecurities().map((s) => s.ticker)).toEqual(['SHOP']);
	});

	it('says when the latest close already meets it, and still saves it', () => {
		priceQueries.upsertCloses(SHOP.id, [
			{ date: '2026-12-02', close: '190' },
			{ date: '2026-12-03', close: '210.5' }
		]);

		const result = create({ securityId: SHOP.id, direction: 'at_or_above', price: '200' });

		expect(result).toEqual({
			ok: true,
			met: { date: '2026-12-03', close: '210.5' },
			id: expect.any(String)
		});
		expect(alertQueries.armed()).toHaveLength(1);
	});

	it('compares the latest close in the share terms of a split after it', () => {
		// A 2-for-1 on 12-04 halves the 12-03 close of 210 to 105 in today's terms.
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '210' }]);
		db()
			.insert(schema.securitySplit)
			.values({
				securityId: SHOP.id,
				exDate: '2026-12-04',
				numerator: '2',
				denominator: '1',
				source: 'user',
				status: 'applied'
			})
			.run();

		expect(create({ securityId: SHOP.id, direction: 'at_or_above', price: '200' })).toEqual({
			ok: true,
			met: null,
			id: expect.any(String)
		});
		expect(create({ securityId: SHOP.id, direction: 'at_or_below', price: '110' })).toEqual({
			ok: true,
			met: { date: '2026-12-03', close: '210' },
			id: expect.any(String)
		});
	});

	it('refuses an alert that would track one security too many', () => {
		for (const s of others.slice(0, 2)) {
			create({ securityId: s.id, direction: 'at_or_above', price: '1' }, 2);
		}

		const result = create({ securityId: SHOP.id, direction: 'at_or_above', price: '1' }, 2);

		expect(result).toEqual({
			ok: false,
			status: 409,
			text: expect.stringMatching(/2 securities/),
			reason: 'tracked_cap'
		});
		expect(alertQueries.armed()).toHaveLength(2);
	});

	it('allows a second alert on a security already tracked at the cap', () => {
		create({ securityId: SHOP.id, direction: 'at_or_above', price: '1' }, 1);

		expect(create({ securityId: SHOP.id, direction: 'at_or_below', price: '1' }, 1)).toMatchObject({
			ok: true
		});
	});

	it('re-arms a fired alert, checked again from the latest close, under the cap', () => {
		create({ securityId: SHOP.id, direction: 'at_or_above', price: '1' }, 1);
		const [shop] = alertQueries.armed();
		alertQueries.fire(db(), shop.id, {
			firedDate: '2026-12-03',
			firedClose: '5',
			firedAt: new Date('2026-12-04T03:00:00Z')
		});
		create({ securityId: others[0].id, direction: 'at_or_above', price: '1' }, 1);

		const refused = writeAlert(
			TEST_USER.id,
			{ kind: 'rearm', id: shop.id },
			{ maxTracked: 1, today: TODAY }
		);
		expect(refused).toMatchObject({ ok: false, status: 409 });

		const rearmed = writeAlert(
			TEST_USER.id,
			{ kind: 'rearm', id: shop.id },
			{ maxTracked: 2, today: TODAY }
		);
		expect(rearmed).toEqual({ ok: true, id: shop.id, met: null });
		expect(alertQueries.listForUser(TEST_USER.id).find((a) => a.id === shop.id)).toMatchObject({
			state: 'armed',
			firedDate: null,
			firedClose: null
		});
	});

	it('refuses to re-arm an alert that is already armed', () => {
		create({ securityId: SHOP.id, direction: 'at_or_above', price: '1' });
		const [shop] = alertQueries.armed();

		expect(
			writeAlert(TEST_USER.id, { kind: 'rearm', id: shop.id }, { maxTracked: 6, today: TODAY })
		).toMatchObject({ ok: false, status: 409 });
	});

	it("deletes the user's alert, and 404s one that's gone or another user's", () => {
		create({ securityId: SHOP.id, direction: 'at_or_above', price: '1' });
		const [shop] = alertQueries.armed();
		const del = (userId: string) =>
			writeAlert(userId, { kind: 'delete', id: shop.id }, { maxTracked: 6, today: TODAY });

		expect(del('someone-else')).toMatchObject({ ok: false, status: 404 });
		expect(del(TEST_USER.id)).toEqual({ ok: true, id: shop.id, met: null });
		expect(del(TEST_USER.id)).toMatchObject({ ok: false, status: 404 });
		expect(trackedSecurities()).toEqual([]);
	});
});
