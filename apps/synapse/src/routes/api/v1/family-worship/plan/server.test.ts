// GET /api/v1/family-worship/plan against the real Family Worship module and migrations in
// in-memory SQLite. Only the API-key check is stubbed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Db } from '#lib/server/notification-jobs/run-job.js';
import { buildTestDb, TEST_USER } from '#lib/server/notification-jobs/test-harness.js';

const state = vi.hoisted(() => ({ db: null as unknown, scopes: [] as string[] }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/api/require-api-key.js', () => ({
	requireApiKey: async (_request: Request, scope: string) =>
		state.scopes.includes(scope)
			? { ok: true, userId: 'user-1', apiKeyId: 'key-1' }
			: { ok: false, status: 403, code: 'forbidden', message: `Missing scope ${scope}` }
}));

const { GET } = await import('./+server');
const { rescheduleWeek } = await import('#lib/server/family-worship/family-worship.js');

// Tuesday 24 Nov 2026, 1:00 PM Vancouver. This week starts Monday 23 Nov.
const NOW = new Date('2026-11-24T20:00:00Z');

type Event = Parameters<typeof GET>[0];

function get(query = '') {
	const url = new URL(`https://synapse.test/api/v1/family-worship/plan${query}`);
	return GET({ request: new Request(url), url, params: {} } as unknown as Event);
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	state.db = buildTestDb();
	state.scopes = ['family-worship:read'];
});

afterEach(() => {
	vi.useRealTimers();
});

describe('GET /api/v1/family-worship/plan', () => {
	it("gives a Rescheduled Week's Scheduled Day as its date, and marks it", async () => {
		rescheduleWeek(state.db as Db, TEST_USER.id, '2026-11-23', '2026-11-27');

		const response = await get('?weeks=2&lookbackWeeks=0');

		expect(response.status).toBe(200);
		const { data } = await response.json();
		expect(data).toMatchObject([
			{ weekStart: '2026-11-23', date: '2026-11-27', rescheduled: true, isCurrent: true },
			{ weekStart: '2026-11-30', date: '2026-12-02', rescheduled: false }
		]);
	});

	it('needs family-worship:read', async () => {
		state.scopes = [];

		expect((await get()).status).toBe(403);
	});
});
