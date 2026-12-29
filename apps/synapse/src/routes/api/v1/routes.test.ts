import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { API_SCOPES } from '#lib/api-scopes.js';
import * as schema from '#lib/server/db/schema/index.js';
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
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

const agenda = await import('./agenda/+server');
const plannedWeek = await import('./family-worship/plan/[weekStart]/+server');
const sessions = await import('./family-worship/sessions/+server');
const session = await import('./family-worship/sessions/[id]/+server');
const skippedWeeks = await import('./family-worship/skipped-weeks/+server');
const topics = await import('./family-worship/topics/+server');
const journal = await import('./journal/+server');
const journalEntry = await import('./journal/[id]/+server');
const meals = await import('./meals/+server');
const meal = await import('./meals/[id]/+server');
const meditation = await import('./meditation/+server');
const mood = await import('./mood/+server');
const people = await import('./people/+server');
const tasks = await import('./tasks/+server');
const task = await import('./tasks/[id]/+server');
const visits = await import('./visits/+server');
const visit = await import('./visits/[id]/+server');
const weighIns = await import('./weigh-ins/+server');
const workouts = await import('./workouts/+server');
const workout = await import('./workouts/[id]/+server');

// Tuesday 1:00 PM in Vancouver.
const NOW = new Date('2026-11-24T20:00:00Z');
const OTHER_USER = { id: 'user-2', name: 'Other', email: 'other@example.com' };

type Handler = (event: never) => Response | Promise<Response>;
type Sent = { params?: Record<string, string>; body?: unknown; query?: string };
type Row = { id: string };

async function send(handler: Handler, { params = {}, body, query = '' }: Sent = {}) {
	const url = new URL(`https://synapse.test/api/v1/x${query}`);
	const init = body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) };
	const response = await handler({ request: new Request(url, init), url, params } as never);
	const { data, error } = await response.json();
	return { status: response.status, data, error };
}

const db = () => state.db as Db;
const ids = (rows: Row[]) => rows.map((row) => row.id);

/** `mine-1` is dated 20 Nov and `mine-2` 23 Nov. `theirs` belongs to the other user. */
function seed() {
	state.db = buildTestDb();
	db()
		.insert(schema.user)
		.values({ ...OTHER_USER, createdAt: NOW, updatedAt: NOW })
		.run();

	const owned = [
		{ id: 'mine-1', userId: TEST_USER.id, date: '2026-11-20' },
		{ id: 'mine-2', userId: TEST_USER.id, date: '2026-11-23' },
		{ id: 'theirs', userId: OTHER_USER.id, date: '2026-11-23' }
	];
	const rows = <T>(build: (row: (typeof owned)[number], index: number) => T) => owned.map(build);

	db()
		.insert(schema.journalEntries)
		.values(rows((row) => ({ ...row, content: `Entry ${row.id}` })))
		.run();
	db()
		.insert(schema.mealLogs)
		.values(
			rows((row, i) => ({
				...row,
				timeOfDay: i === 0 ? 'lunch' : 'dinner',
				description: `Meal ${row.id}`
			}))
		)
		.run();
	db()
		.insert(schema.workoutLogs)
		.values(rows((row, i) => ({ ...row, type: i === 0 ? ('walk' as const) : ('hiit' as const) })))
		.run();
	db()
		.insert(schema.weightEntries)
		.values(rows((row) => ({ ...row, weightLbs: 180 })))
		.run();
	db()
		.insert(schema.goalWeights)
		.values({ userId: OTHER_USER.id, targetWeightLbs: 150, setDate: '2026-11-01' })
		.run();
	db()
		.insert(schema.moodLogs)
		.values(rows((row) => ({ ...row, mood: 'calm' as const })))
		.run();
	db()
		.insert(schema.dailyAgendaEntries)
		.values(rows((row) => ({ ...row, title: `Agenda ${row.id}`, sourceType: 'custom' as const })))
		.run();
	db()
		.insert(schema.tasks)
		.values(
			rows(({ id, userId }, i) => ({
				id,
				userId,
				taskNumber: i + 1,
				title: `Task ${id}`,
				priority: i + 1,
				state: i === 0 ? ('done' as const) : ('new' as const),
				createdAt: new Date(NOW.getTime() + i * 1000)
			}))
		)
		.run();
	db()
		.insert(schema.people)
		.values(rows(({ id, userId }) => ({ id, userId, name: `Person ${id}` })))
		.run();
	db()
		.insert(schema.visits)
		.values(rows((row) => ({ ...row, personId: row.id })))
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
	db()
		.insert(schema.meditationSessions)
		.values(
			rows(({ id, userId, date }) => ({
				id,
				userId,
				routineId: 'routine',
				completedAt: new Date(`${date}T20:00:00Z`)
			}))
		)
		.run();
	db()
		.insert(schema.familyWorshipTopics)
		.values(
			rows(({ id, userId }, i) => ({
				id,
				userId,
				title: `Topic ${id}`,
				description: '',
				queuePosition: i
			}))
		)
		.run();
	db()
		.insert(schema.familyWorshipSessions)
		.values(
			rows((row) => ({
				...row,
				topicId: row.id,
				weekStart: row.date === '2026-11-20' ? '2026-11-16' : '2026-11-23'
			}))
		)
		.run();
}

const auditTrail = () =>
	db()
		.select({
			userId: schema.apiAuditLog.userId,
			apiKeyId: schema.apiAuditLog.apiKeyId,
			method: schema.apiAuditLog.method,
			action: schema.apiAuditLog.action,
			statusCode: schema.apiAuditLog.statusCode
		})
		.from(schema.apiAuditLog)
		.all();

const audited = (method: string, action: string, statusCode: number) => [
	{ userId: TEST_USER.id, apiKeyId: 'key-1', method, action, statusCode }
];

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	seed();
	state.scopes = [...API_SCOPES];
});

afterEach(() => {
	vi.useRealTimers();
});

const NEXT_WEEK = '2026-11-30';

const READS: [name: string, handler: Handler, scope: string, sent?: Sent][] = [
	['agenda', agenda.GET, 'agenda:read'],
	['family worship sessions', sessions.GET, 'family-worship:read'],
	['family worship topics', topics.GET, 'family-worship:read'],
	['journal', journal.GET, 'journal:read'],
	['journal entry', journalEntry.GET, 'journal:read', { params: { id: 'mine-1' } }],
	['meals', meals.GET, 'meals:read'],
	['meal', meal.GET, 'meals:read', { params: { id: 'mine-1' } }],
	['meditation', meditation.GET, 'meditation:read'],
	['mood', mood.GET, 'mood:read'],
	['people', people.GET, 'people:read'],
	['tasks', tasks.GET, 'tasks:read'],
	['task', task.GET, 'tasks:read', { params: { id: 'mine-1' } }],
	['visits', visits.GET, 'visits:read'],
	['visit', visit.GET, 'visits:read', { params: { id: 'mine-1' } }],
	['weigh-ins', weighIns.GET, 'weigh-ins:read'],
	['workouts', workouts.GET, 'workouts:read'],
	['workout', workout.GET, 'workouts:read', { params: { id: 'mine-1' } }]
];

const WRITES: [name: string, handler: Handler, scope: string, sent: Sent][] = [
	[
		'plan a week',
		plannedWeek.PUT,
		'family-worship:write',
		{ params: { weekStart: NEXT_WEEK }, body: { topicId: 'mine-1' } }
	],
	[
		'clear a week',
		plannedWeek.DELETE,
		'family-worship:write',
		{ params: { weekStart: NEXT_WEEK } }
	],
	[
		'log a session',
		sessions.POST,
		'family-worship:write',
		{ body: { date: '2026-11-11', topicId: 'mine-1' } }
	],
	[
		'edit a session',
		session.PATCH,
		'family-worship:write',
		{ params: { id: 'mine-1' }, body: { note: 'Edited' } }
	],
	['skip a week', skippedWeeks.POST, 'family-worship:write', { body: { weekStart: NEXT_WEEK } }],
	[
		'add a journal entry',
		journal.POST,
		'journal:write',
		{ body: { date: '2026-11-24', content: 'New' } }
	],
	[
		'edit a journal entry',
		journalEntry.PATCH,
		'journal:write',
		{ params: { id: 'mine-1' }, body: { content: 'Edited' } }
	],
	[
		'add a meal',
		meals.POST,
		'meals:write',
		{ body: { date: '2026-11-24', timeOfDay: 'lunch', description: 'New' } }
	],
	[
		'edit a meal',
		meal.PATCH,
		'meals:write',
		{ params: { id: 'mine-1' }, body: { description: 'Edited' } }
	],
	['save a mood', mood.POST, 'mood:write', { body: { date: '2026-11-24', mood: 'happy' } }],
	['add a task', tasks.POST, 'tasks:write', { body: { title: 'New', priority: 1 } }],
	[
		'edit a task',
		task.PATCH,
		'tasks:write',
		{ params: { id: 'mine-1' }, body: { title: 'Edited' } }
	],
	[
		'log a visit',
		visits.POST,
		'visits:write',
		{ body: { personId: 'mine-1', date: '2026-11-24' } }
	],
	[
		'edit a visit',
		visit.PATCH,
		'visits:write',
		{ params: { id: 'mine-1' }, body: { notes: 'Edited' } }
	],
	[
		'add a weigh-in',
		weighIns.POST,
		'weigh-ins:write',
		{ body: { date: '2026-11-24', weightLbs: 179 } }
	],
	[
		'add a workout',
		workouts.POST,
		'workouts:write',
		{ body: { date: '2026-11-24', type: 'walk' } }
	],
	[
		'edit a workout',
		workout.PATCH,
		'workouts:write',
		{ params: { id: 'mine-1' }, body: { notes: 'Edited' } }
	]
];

describe('scopes', () => {
	it.each([...READS, ...WRITES])('%s needs its own scope', async (_name, handler, scope, sent) => {
		state.scopes = API_SCOPES.filter((granted) => granted !== scope);
		expect((await send(handler, sent)).status).toBe(403);
		expect(auditTrail()).toEqual([]);

		state.scopes = [scope];
		expect((await send(handler, sent)).status).toBeLessThan(300);
	});
});

describe('reads', () => {
	const LISTS: [name: string, handler: Handler, expected: string[]][] = [
		['family worship sessions', sessions.GET, ['mine-2', 'mine-1']],
		['family worship topics', topics.GET, ['mine-1', 'mine-2']],
		['journal', journal.GET, ['mine-2', 'mine-1']],
		['meals', meals.GET, ['mine-2', 'mine-1']],
		['meditation', meditation.GET, ['mine-2', 'mine-1']],
		['mood', mood.GET, ['mine-1', 'mine-2']],
		['people', people.GET, ['mine-1', 'mine-2']],
		['tasks', tasks.GET, ['mine-2', 'mine-1']],
		['visits', visits.GET, ['mine-2', 'mine-1']],
		['workouts', workouts.GET, ['mine-2', 'mine-1']]
	];

	it.each(LISTS)(
		"%s lists only the key owner's rows, in order",
		async (_name, handler, expected) => {
			const { status, data } = await send(handler);
			expect(status).toBe(200);
			expect(ids(data)).toEqual(expected);
		}
	);

	it("weigh-ins leaves out other users' weights and goal", async () => {
		const { data } = await send(weighIns.GET);
		expect(ids(data.weighIns)).toEqual(['mine-2', 'mine-1']);
		expect(data.goalWeight).toBeNull();
		expect(data.weighIns[0]).not.toHaveProperty('userId');
	});

	it("agenda gives one day of the key owner's entries, today by default", async () => {
		const { data } = await send(agenda.GET, { query: '?date=2026-11-23' });
		expect(data.date).toBe('2026-11-23');
		expect(ids(data.entries)).toEqual(['mine-2']);

		expect((await send(agenda.GET)).data).toEqual({ date: '2026-11-24', entries: [] });
	});

	it.each([
		['journal entry', journalEntry.GET],
		['meal', meal.GET],
		['task', task.GET],
		['visit', visit.GET],
		['workout', workout.GET]
	] as [string, Handler][])("%s is 404 for another user's id", async (_name, handler) => {
		expect(await send(handler, { params: { id: 'mine-1' } })).toMatchObject({
			status: 200,
			data: { id: 'mine-1' }
		});
		expect(await send(handler, { params: { id: 'theirs' } })).toMatchObject({
			status: 404,
			error: { code: 'not_found' }
		});
	});

	it.each([
		['journal', journal.GET],
		['meals', meals.GET],
		['meditation', meditation.GET],
		['mood', mood.GET],
		['workouts', workouts.GET]
	] as [string, Handler][])('%s filters by an inclusive date range', async (_name, handler) => {
		const range = async (startDate: string, endDate: string) =>
			ids((await send(handler, { query: `?startDate=${startDate}&endDate=${endDate}` })).data);

		expect(await range('2026-11-20', '2026-11-20')).toEqual(['mine-1']);
		expect(await range('2026-11-21', '2026-11-23')).toEqual(['mine-2']);
		expect(await range('2026-11-21', '2026-11-22')).toEqual([]);
	});

	it('weigh-ins filters by an inclusive date range', async () => {
		const { data } = await send(weighIns.GET, {
			query: '?startDate=2026-11-20&endDate=2026-11-22'
		});
		expect(ids(data.weighIns)).toEqual(['mine-1']);
	});

	it('meditation counts a late-evening session on its Vancouver day', async () => {
		// 10:30 or 11:30 PM on the 20th in Vancouver, already the 21st in UTC.
		db()
			.update(schema.meditationSessions)
			.set({ completedAt: new Date('2026-11-21T06:30:00Z') })
			.where(eq(schema.meditationSessions.id, 'mine-1'))
			.run();

		const on = async (date: string) =>
			ids((await send(meditation.GET, { query: `?startDate=${date}&endDate=${date}` })).data);
		expect(await on('2026-11-20')).toEqual(['mine-1']);
		expect(await on('2026-11-21')).toEqual([]);
	});

	it.each([
		['journal by content', journal.GET, '?content=mine-1', ['mine-1']],
		['meals by time of day', meals.GET, '?timeOfDay=lunch', ['mine-1']],
		['sessions by topic', sessions.GET, '?topicId=mine-1', ['mine-1']],
		['tasks by state', tasks.GET, '?state=done', ['mine-1']],
		['tasks by priority', tasks.GET, '?priority=2', ['mine-2']],
		['visits by person', visits.GET, '?personId=mine-1', ['mine-1']],
		["visits by another user's person", visits.GET, '?personId=theirs', []],
		['workouts by type', workouts.GET, '?type=walk', ['mine-1']],
		['tasks with a limit', tasks.GET, '?limit=1', ['mine-2']]
	] as [string, Handler, string, string[]][])(
		'filters %s',
		async (_name, handler, query, expected) => {
			expect(ids((await send(handler, { query })).data)).toEqual(expected);
		}
	);

	it('people leaves out archived ones unless asked', async () => {
		db()
			.update(schema.people)
			.set({ isArchived: true })
			.where(eq(schema.people.id, 'mine-1'))
			.run();

		expect(ids((await send(people.GET)).data)).toEqual(['mine-2']);
		expect(ids((await send(people.GET, { query: '?includeArchived=true' })).data)).toEqual([
			'mine-1',
			'mine-2'
		]);
	});

	it('refuses an invalid query', async () => {
		expect(await send(journal.GET, { query: '?startDate=2026-11-20' })).toMatchObject({
			status: 400,
			error: { code: 'validation_failed' }
		});
	});

	it.each(READS)(
		'%s answers a database failure with a generic 500',
		async (_name, handler, _scope, sent) => {
			state.db = null;
			const { status, error } = await send(handler, sent);
			expect(status).toBe(500);
			expect(error.code).toBe('internal_error');
			expect(error.message).toMatch(/^Failed to load/);
		}
	);
});

describe('writes', () => {
	it.each(WRITES)('%s records the write in the audit log', async (_name, handler, scope, sent) => {
		const { status } = await send(handler, sent);
		expect(auditTrail()).toEqual([
			expect.objectContaining({
				userId: TEST_USER.id,
				apiKeyId: 'key-1',
				action: scope,
				statusCode: status
			})
		]);
	});

	it.each([
		['journal entry', journal.POST, schema.journalEntries, { date: '2026-11-24', content: 'New' }],
		[
			'meal',
			meals.POST,
			schema.mealLogs,
			{ date: '2026-11-24', timeOfDay: 'lunch', description: 'New' }
		],
		['task', tasks.POST, schema.tasks, { title: 'New', priority: 1 }],
		['visit', visits.POST, schema.visits, { personId: 'mine-1', date: '2026-11-24' }],
		['weigh-in', weighIns.POST, schema.weightEntries, { date: '2026-11-24', weightLbs: 179 }],
		['workout', workouts.POST, schema.workoutLogs, { date: '2026-11-24', type: 'walk' }],
		[
			'session',
			sessions.POST,
			schema.familyWorshipSessions,
			{ date: '2026-11-11', topicId: 'mine-1' }
		]
	] as [string, Handler, typeof schema.journalEntries, Record<string, unknown>][])(
		'creates a %s for the key owner, whatever userId the body sends',
		async (_name, handler, table, body) => {
			const { status, data } = await send(handler, { body: { ...body, userId: OTHER_USER.id } });
			expect(status).toBe(201);

			const [row] = db().select().from(table).where(eq(table.id, data.id)).all();
			expect(row).toMatchObject({ ...body, userId: TEST_USER.id });
		}
	);

	it.each([
		['journal entry', journalEntry.PATCH, schema.journalEntries, { content: 'Edited' }],
		['meal', meal.PATCH, schema.mealLogs, { description: 'Edited' }],
		['task', task.PATCH, schema.tasks, { title: 'Edited' }],
		['visit', visit.PATCH, schema.visits, { notes: 'Edited' }],
		['workout', workout.PATCH, schema.workoutLogs, { notes: 'Edited' }],
		['session', session.PATCH, schema.familyWorshipSessions, { note: 'Edited' }]
	] as [string, Handler, typeof schema.journalEntries, Record<string, unknown>][])(
		"edits the key owner's %s and refuses another user's",
		async (_name, handler, table, body) => {
			const read = (id: string) => db().select().from(table).where(eq(table.id, id)).get();
			const theirs = read('theirs');

			expect((await send(handler, { params: { id: 'theirs' }, body })).status).toBe(404);
			expect(read('theirs')).toEqual(theirs);
			expect(auditTrail()).toMatchObject([{ userId: TEST_USER.id, statusCode: 404 }]);

			expect((await send(handler, { params: { id: 'mine-1' }, body })).status).toBe(200);
			expect(read('mine-1')).toMatchObject(body);
		}
	);

	it("refuses to log a visit to another user's person", async () => {
		const { status } = await send(visits.POST, {
			body: { personId: 'theirs', date: '2026-11-24' }
		});
		expect(status).toBe(404);
		expect(auditTrail()).toEqual(audited('POST', 'visits:write', 404));
	});

	it.each([
		['plan', plannedWeek.PUT, { params: { weekStart: NEXT_WEEK }, body: { topicId: 'theirs' } }],
		['log', sessions.POST, { body: { date: '2026-11-11', topicId: 'theirs' } }],
		['move a session to', session.PATCH, { params: { id: 'mine-1' }, body: { topicId: 'theirs' } }]
	] as [string, Handler, Sent][])(
		"refuses to %s another user's family worship topic",
		async (_name, handler, sent) => {
			expect(await send(handler, sent)).toMatchObject({
				status: 404,
				error: { reason: 'not_found' }
			});
		}
	);

	it("plans, skips and clears only the key owner's week", async () => {
		const planned = () =>
			db()
				.select({
					userId: schema.familyWorshipPlannedWeeks.userId,
					topicId: schema.familyWorshipPlannedWeeks.topicId
				})
				.from(schema.familyWorshipPlannedWeeks)
				.all();
		const theirs = { userId: OTHER_USER.id, topicId: 'theirs' };
		db()
			.insert(schema.familyWorshipPlannedWeeks)
			.values({ ...theirs, weekStart: NEXT_WEEK })
			.run();
		const params = { weekStart: NEXT_WEEK };

		await send(plannedWeek.PUT, { params, body: { topicId: 'mine-1' } });
		expect(planned()).toEqual([theirs, { userId: TEST_USER.id, topicId: 'mine-1' }]);

		expect((await send(plannedWeek.DELETE, { params })).data).toEqual({ ...params, topicId: null });
		expect(planned()).toEqual([theirs]);

		await send(skippedWeeks.POST, { body: { ...params, reason: 'Away' } });
		expect(planned()).toEqual([theirs]);
		expect(db().select().from(schema.familyWorshipSkippedWeeks).all()).toMatchObject([
			{ userId: TEST_USER.id, weekStart: NEXT_WEEK, reason: 'Away' }
		]);
	});

	it("keeps a session's other fields when only one is sent", async () => {
		await send(session.PATCH, { params: { id: 'mine-1' }, body: { note: 'Kept' } });
		const { data } = await send(session.PATCH, {
			params: { id: 'mine-1' },
			body: { topicId: 'mine-2' }
		});
		expect(data).toMatchObject({ date: '2026-11-20', topicId: 'mine-2', note: 'Kept' });
	});

	it("saves a mood over the key owner's own, never another user's", async () => {
		const { status } = await send(mood.POST, { body: { date: '2026-11-23', mood: 'happy' } });
		expect(status).toBe(200);

		const moods = db()
			.select({ id: schema.moodLogs.id, mood: schema.moodLogs.mood })
			.from(schema.moodLogs)
			.where(eq(schema.moodLogs.date, '2026-11-23'))
			.all();
		expect(moods).toEqual([
			{ id: 'mine-2', mood: 'happy' },
			{ id: 'theirs', mood: 'calm' }
		]);
	});

	it('refuses a duplicate task title', async () => {
		expect(await send(tasks.POST, { body: { title: 'Task mine-2', priority: 1 } })).toMatchObject({
			status: 400,
			error: { message: 'A task with this name already exists.' }
		});
	});

	it.each(WRITES.filter(([, , , sent]) => sent.body))(
		'%s refuses an invalid body without recording a write',
		async (_name, handler, _scope, sent) => {
			expect(await send(handler, { ...sent, body: [] })).toMatchObject({
				status: 400,
				error: { code: 'validation_failed' }
			});
			expect(auditTrail()).toEqual([]);
		}
	);
});
