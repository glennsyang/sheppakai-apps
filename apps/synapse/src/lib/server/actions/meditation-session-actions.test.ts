import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as schema from '#lib/server/db/schema/index.js';
import type { Db } from '#lib/server/notification-jobs/run-job.js';
import { buildTestDb, TEST_USER } from '#lib/server/notification-jobs/test-harness.js';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

const { handleDeleteSession, handleUpdateSession } = await import('./meditation-session-actions');

const COMPLETED = new Date('2026-11-20T20:00:00Z');
const NOW = new Date('2026-11-24T20:00:00Z');
const OTHER_USER = { id: 'user-2', name: 'Other', email: 'other@example.com' };

const db = () => state.db as Db;
const read = (id: string) =>
	db().select().from(schema.meditationSessions).where(eq(schema.meditationSessions.id, id)).get();

function post(fields: Record<string, string>) {
	return new Request('https://synapse.test/meditation', {
		method: 'POST',
		body: new URLSearchParams(fields)
	});
}

/** Successful and failed actions differ in shape: `fail()` nests the form under `data`. */
function outcome(result: unknown) {
	const {
		status = 200,
		data,
		form
	} = result as {
		status?: number;
		data?: { form: { message?: unknown } };
		form?: { message?: unknown };
	};
	return { status, message: (data?.form ?? form)?.message };
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	state.db = buildTestDb();
	db()
		.insert(schema.user)
		.values({ ...OTHER_USER, createdAt: COMPLETED, updatedAt: COMPLETED })
		.run();
	db()
		.insert(schema.meditationRoutines)
		.values({
			id: 'routine',
			title: 'Breathe',
			linkUrl: 'https://example.com',
			durationMinutes: 10,
			moodTags: '[]'
		})
		.run();
	const session = {
		routineId: 'routine',
		completedAt: COMPLETED,
		preMoodRating: 2,
		moodRating: 4,
		notes: 'Before',
		createdAt: COMPLETED,
		updatedAt: COMPLETED
	};
	db()
		.insert(schema.meditationSessions)
		.values([
			{ ...session, id: 'mine', userId: TEST_USER.id },
			{ ...session, id: 'theirs', userId: OTHER_USER.id }
		])
		.run();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('handleUpdateSession', () => {
	const edit = {
		completed_at: '2026-11-21T07:30',
		pre_mood_rating: '1',
		mood_rating: '5',
		notes: 'After'
	};

	it('saves the edit, reading the time as Vancouver time', async () => {
		const theirs = read('theirs');
		const result = await handleUpdateSession(post({ id: 'mine', ...edit }), TEST_USER.id);

		expect(outcome(result)).toMatchObject({ status: 200, message: { type: 'success' } });
		const saved = read('mine');
		expect(saved).toMatchObject({
			preMoodRating: 1,
			moodRating: 5,
			notes: 'After',
			createdAt: COMPLETED,
			updatedAt: NOW
		});
		expect(saved?.completedAt.toLocaleString('sv-SE', { timeZone: 'America/Vancouver' })).toBe(
			'2026-11-21 07:30:00'
		);
		expect(read('theirs')).toEqual(theirs);
	});

	it('clears ratings and notes that are left out', async () => {
		await handleUpdateSession(
			post({ id: 'mine', completed_at: edit.completed_at, notes: '' }),
			TEST_USER.id
		);
		expect(read('mine')).toMatchObject({ preMoodRating: null, moodRating: null, notes: null });
	});

	it("refuses another user's session with a 404 and leaves it unchanged", async () => {
		const theirs = read('theirs');
		const result = await handleUpdateSession(post({ id: 'theirs', ...edit }), TEST_USER.id);

		expect(outcome(result)).toEqual({
			status: 404,
			message: { type: 'error', text: 'Session not found' }
		});
		expect(read('theirs')).toEqual(theirs);
	});

	it.each([
		['an unreadable time', { completed_at: 'yesterday' }],
		['a rating above 5', { mood_rating: '6' }]
	])('refuses %s', async (_name, invalid) => {
		const before = read('mine');
		const result = await handleUpdateSession(
			post({ id: 'mine', ...edit, ...invalid }),
			TEST_USER.id
		);
		expect(outcome(result).status).toBe(400);
		expect(read('mine')).toEqual(before);
	});

	it('answers a database failure with a 500 message', async () => {
		state.db = null;
		const result = await handleUpdateSession(post({ id: 'mine', ...edit }), TEST_USER.id);
		expect(outcome(result)).toMatchObject({ status: 500, message: { type: 'error' } });
	});
});

describe('handleDeleteSession', () => {
	it("deletes the user's own session and never another user's", async () => {
		await handleDeleteSession(post({ session_id: 'theirs' }), TEST_USER.id);
		expect(read('theirs')).toBeDefined();

		await handleDeleteSession(post({ session_id: 'mine' }), TEST_USER.id);
		expect(read('mine')).toBeUndefined();
	});

	it('refuses a missing session id', async () => {
		expect(outcome(await handleDeleteSession(post({}), TEST_USER.id)).status).toBe(400);
	});

	it('answers a database failure with a 500 message', async () => {
		state.db = null;
		const result = await handleDeleteSession(post({ session_id: 'mine' }), TEST_USER.id);
		expect(outcome(result)).toMatchObject({ status: 500, message: { type: 'error' } });
	});
});
