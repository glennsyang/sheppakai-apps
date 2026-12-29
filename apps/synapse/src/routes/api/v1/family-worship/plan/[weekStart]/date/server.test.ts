import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as schema from '#lib/server/db/schema/index.js';
import type { Db } from '#lib/server/notification-jobs/run-job.js';
import { buildTestDb, TEST_USER } from '#lib/server/notification-jobs/test-harness.js';

const state = vi.hoisted(() => ({ db: null as unknown, scopes: [] as string[] }));

vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/api/audit-log.js', () => ({ recordApiWrite: async () => {} }));
vi.mock('#lib/server/api/require-api-key.js', () => ({
	requireApiKey: async (_request: Request, scope: string) =>
		state.scopes.includes(scope)
			? { ok: true, userId: 'user-1', apiKeyId: 'key-1' }
			: { ok: false, status: 403, code: 'forbidden', message: `Missing scope ${scope}` }
}));

const { DELETE, PUT } = await import('./+server');
const { getWeekOf, rescheduleWeek } = await import('#lib/server/family-worship/family-worship.js');

const WEEK = '2026-11-23';
const path = `/api/v1/family-worship/plan/${WEEK}/date`;

type Handler = typeof PUT;
type Event = Parameters<Handler>[0];

function call(handler: Handler, method: 'PUT' | 'DELETE', weekStart: string, body?: unknown) {
	const url = new URL(`https://synapse.test/api/v1/family-worship/plan/${weekStart}/date`);
	const request = new Request(url, {
		method,
		headers: { 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	return handler({ request, url, params: { weekStart } } as unknown as Event);
}

const week = () => getWeekOf(state.db as Db, TEST_USER.id, WEEK);

beforeEach(() => {
	state.db = buildTestDb();
	state.scopes = ['family-worship:write'];
});

describe(`PUT ${path}`, () => {
	it('reschedules the week and answers with its Scheduled Day', async () => {
		const response = await call(PUT, 'PUT', WEEK, { date: '2026-11-26' });

		expect(response.status).toBe(200);
		expect((await response.json()).data).toEqual({
			weekStart: WEEK,
			date: '2026-11-26',
			rescheduled: true
		});
		expect(week()).toMatchObject({ date: '2026-11-26', rescheduled: true });
	});

	it('answers 400 for a date outside the week', async () => {
		const response = await call(PUT, 'PUT', WEEK, { date: '2026-11-30' });

		expect(response.status).toBe(400);
		expect((await response.json()).error).toMatchObject({ reason: 'date_outside_week' });
		expect(week().rescheduled).toBe(false);
	});

	it('answers 400 for a weekStart that is not a Monday, or a malformed date', async () => {
		expect((await call(PUT, 'PUT', '2026-11-24', { date: '2026-11-26' })).status).toBe(400);
		expect((await call(PUT, 'PUT', WEEK, { date: 'Thursday' })).status).toBe(400);
	});

	it('needs family-worship:write', async () => {
		state.scopes = ['family-worship:read'];

		const response = await call(PUT, 'PUT', WEEK, { date: '2026-11-26' });

		expect(response.status).toBe(403);
		expect(week().rescheduled).toBe(false);
	});
});

describe(`DELETE ${path}`, () => {
	it('puts the week back on the Usual Weekday', async () => {
		rescheduleWeek(state.db as Db, TEST_USER.id, WEEK, '2026-11-26');

		const response = await call(DELETE, 'DELETE', WEEK);

		expect(response.status).toBe(200);
		expect((await response.json()).data).toEqual({
			weekStart: WEEK,
			date: '2026-11-25',
			rescheduled: false
		});
	});

	it("leaves another user's reschedule of the same week alone", async () => {
		const db = state.db as Db;
		const now = new Date();
		db.insert(schema.user)
			.values({
				id: 'user-2',
				name: 'Other',
				email: 'other@example.com',
				createdAt: now,
				updatedAt: now
			})
			.run();
		rescheduleWeek(db, TEST_USER.id, WEEK, '2026-11-26');
		rescheduleWeek(db, 'user-2', WEEK, '2026-11-27');

		const response = await call(DELETE, 'DELETE', WEEK);

		expect((await response.json()).data).toMatchObject({ date: '2026-11-25', rescheduled: false });
		expect(getWeekOf(db, 'user-2', WEEK)).toMatchObject({ date: '2026-11-27', rescheduled: true });
	});

	it('needs family-worship:write', async () => {
		rescheduleWeek(state.db as Db, TEST_USER.id, WEEK, '2026-11-26');
		state.scopes = [];

		expect((await call(DELETE, 'DELETE', WEEK)).status).toBe(403);
		expect(week().rescheduled).toBe(true);
	});
});
