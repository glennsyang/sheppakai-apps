import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

import type { Security } from '#lib/securities.js';
import { alertQueries, priceQueries } from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { alertsForUser, writeAlert } from './alerts';
import { trackedSecurities } from './tracked-securities';
import { fillWatchBaselines, type WatchValues, watchlistForUser, writeWatch } from './watchlist';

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

const add = (values: Partial<WatchValues> = {}, { maxTracked = 6, today = TODAY } = {}) =>
	writeWatch(
		TEST_USER.id,
		{
			kind: 'create',
			values: {
				securityId: SHOP.id,
				targetPrice: '',
				note: '',
				alsoAlert: false,
				...values
			}
		},
		{ maxTracked, today }
	);

beforeEach(() => {
	state.db = createTestDb();
	db()
		.insert(schema.security)
		.values([SHOP, ...others])
		.run();
});

describe('writeWatch', () => {
	it('adds an entry, with the close when added as its baseline, and tracks its security', () => {
		priceQueries.upsertCloses(SHOP.id, [
			{ date: '2026-12-02', close: '140' },
			{ date: '2026-12-03', close: '150' }
		]);

		expect(add({ targetPrice: '120', note: 'Wait for a dip' })).toMatchObject({
			ok: true,
			met: null
		});

		expect(watchlistForUser(TEST_USER.id, TODAY)).toMatchObject([
			{
				ticker: 'SHOP',
				addedDate: TODAY,
				baselineDate: '2026-12-03',
				shownBaseline: '150',
				shownTarget: '120',
				note: 'Wait for a dip',
				latestClose: { date: '2026-12-03', close: '150' }
			}
		]);
		expect(trackedSecurities().map((s) => s.ticker)).toEqual(['SHOP']);
	});

	it('with "also alert me", arms a close at or below alert at the target price', () => {
		add({ targetPrice: '120', alsoAlert: true });

		expect(alertQueries.listForUser(TEST_USER.id)).toMatchObject([
			{ ticker: 'SHOP', direction: 'at_or_below', price: '120', state: 'armed' }
		]);
	});

	it('warns through `met` when the also-alert is already met by the newest close', () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '110' }]);

		expect(add({ targetPrice: '120', alsoAlert: true })).toMatchObject({
			ok: true,
			met: { date: '2026-12-03', close: '110' }
		});
	});

	it('refuses a watch that would track more securities than the cap, and saves nothing', () => {
		for (const other of others) {
			writeWatch(
				TEST_USER.id,
				{
					kind: 'create',
					values: { securityId: other.id, targetPrice: '', note: '', alsoAlert: false }
				},
				{ maxTracked: 3, today: TODAY }
			);
		}

		expect(add({ targetPrice: '120', alsoAlert: true }, { maxTracked: 3 })).toMatchObject({
			ok: false,
			status: 409,
			text: expect.stringContaining('You already track 3 securities')
		});
		expect(watchlistForUser(TEST_USER.id, TODAY).map((r) => r.ticker)).toEqual(['A', 'B', 'C']);
		expect(alertQueries.listForUser(TEST_USER.id)).toEqual([]);
	});

	it('refuses a security already on the watchlist', () => {
		add();

		expect(add()).toMatchObject({ ok: false, status: 409 });
	});

	it('edits the note and the target price', () => {
		add({ targetPrice: '120' });
		const [entry] = watchlistForUser(TEST_USER.id, TODAY);

		writeWatch(
			TEST_USER.id,
			{ kind: 'update', id: entry.id, values: { targetPrice: '110', note: 'Lower' } },
			{ maxTracked: 6, today: '2026-12-10' }
		);

		expect(watchlistForUser(TEST_USER.id, '2026-12-10')).toMatchObject([
			{ targetPrice: '110', targetPriceDate: '2026-12-10', note: 'Lower' }
		]);
	});

	it('removes an entry, and its security is no longer tracked', () => {
		add();
		const [entry] = watchlistForUser(TEST_USER.id, TODAY);

		expect(
			writeWatch(TEST_USER.id, { kind: 'delete', id: entry.id }, { maxTracked: 6, today: TODAY })
		).toMatchObject({ ok: true, met: null });
		expect(watchlistForUser(TEST_USER.id, TODAY)).toEqual([]);
		expect(trackedSecurities()).toEqual([]);
	});
});

describe('editing the target of an entry with an also-alert', () => {
	const edit = (targetPrice: string, today = TODAY) => {
		const [entry] = watchlistForUser(TEST_USER.id, today);
		return writeWatch(
			TEST_USER.id,
			{ kind: 'update', id: entry.id, values: { targetPrice, note: '' } },
			{ maxTracked: 6, today }
		);
	};

	beforeEach(() => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '150' }]);
	});

	it('moves the alert to the new target', () => {
		add({ targetPrice: '120', alsoAlert: true });

		expect(edit('130')).toMatchObject({ ok: true, met: null });

		expect(alertQueries.listForUser(TEST_USER.id)).toMatchObject([
			{ direction: 'at_or_below', price: '130', state: 'armed' }
		]);
	});

	it('warns when the newest close already meets the moved alert', () => {
		add({ targetPrice: '120', alsoAlert: true });

		expect(edit('155')).toMatchObject({ ok: true, met: { date: '2026-12-03', close: '150' } });
	});

	it('leaves a fired alert, and an alert made on the Alerts page, alone', () => {
		add({ targetPrice: '120', alsoAlert: true });
		const [linked] = alertQueries.armed();
		alertQueries.fire(db(), linked.id, {
			firedDate: '2026-12-03',
			firedClose: '119',
			firedAt: new Date('2026-12-04T03:00:00Z')
		});
		writeAlert(
			TEST_USER.id,
			{ kind: 'create', values: { securityId: SHOP.id, direction: 'at_or_below', price: '100' } },
			{ maxTracked: 6, today: TODAY }
		);

		edit('130');

		expect(alertQueries.listForUser(TEST_USER.id).map((a) => [a.state, a.price])).toEqual([
			['armed', '100'],
			['fired', '120']
		]);
	});

	it('leaves the alert when the target is cleared', () => {
		add({ targetPrice: '120', alsoAlert: true });

		edit('');

		expect(alertQueries.armed()).toMatchObject([{ price: '120' }]);
	});

	it('still edits after the alert is deleted on the Alerts page', () => {
		add({ targetPrice: '120', alsoAlert: true });
		const [linked] = alertQueries.armed();
		writeAlert(TEST_USER.id, { kind: 'delete', id: linked.id }, { maxTracked: 6, today: TODAY });

		expect(edit('130')).toMatchObject({ ok: true, met: null });
		expect(alertQueries.listForUser(TEST_USER.id)).toEqual([]);
	});
});

describe('watchlistForUser', () => {
	const split = (exDate: string, securityId = SHOP.id) =>
		db()
			.insert(schema.securitySplit)
			.values({
				securityId,
				exDate,
				numerator: '2',
				denominator: '1',
				source: 'user',
				status: 'applied'
			})
			.run();

	it('split-adjusts the baseline and target across an ex-date', () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '200' }]);
		add({ targetPrice: '180' });
		// A 2-for-1: 200 then is 100 now, and the close of 110 is up 10%.
		split('2026-12-07');
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-07', close: '110' }]);

		expect(watchlistForUser(TEST_USER.id, '2026-12-07')).toMatchObject([
			{
				baselineClose: '200',
				shownBaseline: '100',
				shownTarget: '90',
				baselineSplitAdjusted: true,
				targetSplitAdjusted: true,
				changeSinceAdded: '10',
				changeSinceAddedPct: '0.1'
			}
		]);
	});

	it('arms the also-alert in the same share terms as the target, across a split since the close', () => {
		// A 2-for-1 goes ex on 12-04 (today), before its close.
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '200' }]);
		split('2026-12-04');

		add({ targetPrice: '180', alsoAlert: true });

		// Both are 180 in the 12-03 close's terms: 90 after the split.
		expect(alertsForUser(TEST_USER.id, '2026-12-05')).toMatchObject([{ shownPrice: '90' }]);
		expect(watchlistForUser(TEST_USER.id, '2026-12-05')).toMatchObject([
			{ shownTarget: '180', targetPriceDate: '2026-12-03' }
		]);
	});

	it('keeps the stored target when an edit saves its split-adjusted value unchanged', () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '200' }]);
		add({ targetPrice: '180' });
		split('2026-12-07');
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-07', close: '110' }]);
		const [entry] = watchlistForUser(TEST_USER.id, '2026-12-07');

		writeWatch(
			TEST_USER.id,
			{ kind: 'update', id: entry.id, values: { targetPrice: '90', note: '' } },
			{ maxTracked: 6, today: '2026-12-08' }
		);

		expect(watchlistForUser(TEST_USER.id, '2026-12-08')).toMatchObject([
			{ targetPrice: '180', targetPriceDate: '2026-12-03', shownTarget: '90', note: null }
		]);
	});

	it('marks only the baseline when the target was set after the split', () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '200' }]);
		add();
		split('2026-12-07');
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-07', close: '110' }]);
		const [entry] = watchlistForUser(TEST_USER.id, '2026-12-07');

		writeWatch(
			TEST_USER.id,
			{ kind: 'update', id: entry.id, values: { targetPrice: '95', note: '' } },
			{ maxTracked: 6, today: '2026-12-08' }
		);

		expect(watchlistForUser(TEST_USER.id, '2026-12-08')).toMatchObject([
			{
				shownBaseline: '100',
				baselineSplitAdjusted: true,
				shownTarget: '95',
				targetSplitAdjusted: false
			}
		]);
	});

	it('is not split-adjusted when no split falls after the baseline', () => {
		split('2026-11-01');
		priceQueries.upsertCloses(SHOP.id, [
			{ date: '2026-12-03', close: '100' },
			{ date: '2026-12-04', close: '95' }
		]);
		add({ targetPrice: '90' });

		expect(watchlistForUser(TEST_USER.id, TODAY)).toMatchObject([
			{
				shownBaseline: '95',
				baselineSplitAdjusted: false,
				targetSplitAdjusted: false,
				changeSinceAdded: '0'
			}
		]);
	});

	it("ignores another security's split, in what is shown and in an edit", () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '200' }]);
		add({ targetPrice: '180' });
		split('2026-12-07', others[0].id);
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-07', close: '210' }]);
		const [entry] = watchlistForUser(TEST_USER.id, '2026-12-07');
		expect(entry).toMatchObject({
			shownBaseline: '200',
			shownTarget: '180',
			baselineSplitAdjusted: false,
			targetSplitAdjusted: false
		});

		writeWatch(
			TEST_USER.id,
			{ kind: 'update', id: entry.id, values: { targetPrice: '90' } },
			{ maxTracked: 6, today: '2026-12-08' }
		);
		expect(watchlistForUser(TEST_USER.id, '2026-12-08')).toMatchObject([
			{ targetPrice: '90', targetPriceDate: '2026-12-07', shownTarget: '90' }
		]);
	});

	it('gives how far the target is from the newest close', () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '200' }]);
		add({ targetPrice: '180' });

		expect(watchlistForUser(TEST_USER.id, TODAY)).toMatchObject([{ targetDistancePct: '-0.1' }]);
	});

	it('has no target distance or adjustment without a target', () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '200' }]);
		add();

		expect(watchlistForUser(TEST_USER.id, TODAY)).toMatchObject([
			{ shownTarget: null, targetSplitAdjusted: false, targetDistancePct: null }
		]);
	});

	it('gives no percentages against a close of zero', () => {
		priceQueries.upsertCloses(SHOP.id, [{ date: '2026-12-03', close: '0' }]);
		add({ targetPrice: '180' });

		expect(watchlistForUser(TEST_USER.id, TODAY)).toMatchObject([
			{ changeSinceAdded: null, changeSinceAddedPct: null, targetDistancePct: null }
		]);
	});

	it('shows an entry added before its first close as awaiting price, then fills its baseline', () => {
		add({ targetPrice: '120' });
		expect(watchlistForUser(TEST_USER.id, TODAY)).toMatchObject([
			{ latestClose: null, shownBaseline: null, changeSinceAdded: null, shownTarget: '120' }
		]);

		priceQueries.upsertCloses(SHOP.id, [
			{ date: '2026-12-03', close: '150' },
			{ date: '2026-12-04', close: '155' },
			{ date: '2026-12-07', close: '160' }
		]);
		fillWatchBaselines();

		expect(watchlistForUser(TEST_USER.id, '2026-12-07')).toMatchObject([
			{
				baselineDate: '2026-12-04',
				shownBaseline: '155',
				latestClose: { date: '2026-12-07', close: '160' },
				changeSinceAdded: '5'
			}
		]);
	});
});
