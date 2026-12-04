import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('./index', async () => {
	const { createMarketData } = await import('./seam');
	const { createFakeAdapter } = await import('./fake');
	const { providerCallCountQueries } = await import('#lib/server/db/queries/index.js');
	const marketData = createMarketData({
		adapter: createFakeAdapter(),
		dailyLimit: 20,
		counter: providerCallCountQueries
	});
	return { getMarketData: () => marketData };
});

import type { Security } from '#lib/securities.js';
import { priceQueries } from '#lib/server/db/queries/index.js';
import * as schema from '#lib/server/db/schema/index.js';
import { createTestDb } from '#lib/server/db/test-db.js';

import { backfillNewSecurity } from './backfill';

const XEQT: Security = {
	id: 'sec-xeqt',
	ticker: 'XEQT',
	market: 'TSX',
	name: 'iShares Core Equity ETF Portfolio',
	type: 'etf',
	currency: 'CAD',
	isin: null
};

beforeEach(() => {
	state.db = createTestDb();
});

it('stores a newly picked Security’s closes without waiting for the next Daily update', async () => {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set in beforeEach
	(state.db as ReturnType<typeof createTestDb>).insert(schema.security).values(XEQT).run();

	await backfillNewSecurity(XEQT);

	expect(priceQueries.closes(XEQT.id).length).toBeGreaterThan(200);
});

it('never rejects, even when storing fails', async () => {
	// No `security` row: the close insert breaks its foreign key.
	await expect(backfillNewSecurity(XEQT)).resolves.toBeUndefined();
});
