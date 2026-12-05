import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/market-data/index.js', () => ({ getMarketData: () => ({}) }));
vi.mock('#lib/server/daily-update.js', () => ({ backfillNewSecurity: vi.fn<() => void>() }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));
vi.mock('#lib/utils/dates.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/utils/dates.js')>()),
	todayInAppTimeZone: () => '2026-12-04'
}));

import { alertQueries, priceQueries } from '#lib/server/db/queries/index.js';
import { security } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { actions } from './+page.server';

const post = (
	action: 'createAlert' | 'rearmAlert' | 'deleteAlert',
	fields: Record<string, string>
) => runAction(actions[action], actionEvent('/alerts', action, fields, { user: TEST_USER }));

const create = (price: string) =>
	post('createAlert', { securityId: 'shop', direction: 'at_or_below', price });

beforeEach(() => {
	const db = createTestDb();
	state.db = db;
	db.insert(security)
		.values({
			id: 'shop',
			ticker: 'SHOP',
			market: 'TSX',
			name: 'Shopify',
			type: 'stock',
			currency: 'CAD'
		})
		.run();
	priceQueries.upsertCloses('shop', [{ date: '2026-12-03', close: '150' }]);
});

describe('alerts page actions', () => {
	it('arms an alert', async () => {
		expect(await create('140')).toMatchObject({
			form: { message: { type: 'success', text: 'Alert armed.' } }
		});
		expect(alertQueries.armed()).toHaveLength(1);
	});

	it('warns when the latest close already meets it, and still saves it', async () => {
		expect(await create('160')).toMatchObject({
			form: {
				message: {
					type: 'warning',
					text: expect.stringContaining('was $150.00, so it fires at the next daily update')
				}
			}
		});
		expect(alertQueries.armed()).toHaveLength(1);
	});

	it('refuses a price that is not a positive number', async () => {
		expect(await create('-1')).toMatchObject({ status: 400 });
		expect(alertQueries.armed()).toEqual([]);
	});

	it('re-arms a fired alert and deletes one', async () => {
		await create('140');
		const [alert] = alertQueries.armed();
		alertQueries.fire(state.db as ReturnType<typeof createTestDb>, alert.id, {
			firedDate: '2026-12-03',
			firedClose: '139',
			firedAt: new Date('2026-12-04T03:00:00Z')
		});

		expect(await post('rearmAlert', { id: alert.id })).toMatchObject({
			form: { message: { type: 'success', text: 'Alert re-armed.' } }
		});
		expect(alertQueries.armed()).toHaveLength(1);

		expect(await post('deleteAlert', { id: alert.id })).toMatchObject({
			form: { message: { type: 'success', text: 'Alert deleted.' } }
		});
		expect(alertQueries.listForUser(TEST_USER.id)).toEqual([]);
	});
});
