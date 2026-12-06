import { isHttpError } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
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

import { priceQueries } from '#lib/server/db/queries/index.js';
import { security } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { load } from './+page.server';

type Loaded = { security: { ticker: string }; latestClose: { close: string } | null };

// `load` is auto-wrapped by @sentry/sveltekit, which reads `event.request` / `event.route`.
function runLoad(id: string) {
	const event = {
		locals: { user: TEST_USER },
		params: { id },
		request: new Request(`https://invest.example.com/securities/${id}`),
		url: new URL(`https://invest.example.com/securities/${id}`),
		route: { id: '/(app)/securities/[id]' }
	};
	return (load as unknown as (e: typeof event) => Promise<Loaded>)(event);
}

beforeEach(() => {
	state.db = createTestDb();
	(state.db as ReturnType<typeof createTestDb>)
		.insert(security)
		.values({
			id: 'sec-shop',
			ticker: 'SHOP',
			market: 'TSX',
			name: 'Shopify Inc',
			type: 'stock',
			currency: 'CAD'
		})
		.run();
});

describe('security page load', () => {
	it('loads the security with its latest close', async () => {
		priceQueries.upsertCloses('sec-shop', [{ date: '2026-12-03', close: '120' }]);

		expect(await runLoad('sec-shop')).toMatchObject({
			security: { ticker: 'SHOP' },
			latestClose: { close: '120' }
		});
	});

	it('answers 404 for a security that does not exist', async () => {
		const failure = await runLoad('nope').catch((e: unknown) => e);

		expect(isHttpError(failure) && failure.status).toBe(404);
	});

	it('answers 500 when the data cannot be read', async () => {
		state.db = undefined;
		const failure = await runLoad('sec-shop').catch((e: unknown) => e);

		expect(isHttpError(failure) && failure.status).toBe(500);
	});
});
