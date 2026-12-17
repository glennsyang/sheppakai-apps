// Planned Weeks, Family Worship Sessions and Skipped Weeks, run through the Family Worship module
// against the app's real schema and migrations in in-memory SQLite.
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import type { Db } from '../notification-jobs/run-job';
import { buildTestDb, TEST_USER } from '../notification-jobs/test-harness';
import {
	archiveTopic,
	clearReschedule,
	clearWeek,
	createTopic,
	deleteSession,
	deleteTopic,
	getHistory,
	getOverdueWeek,
	getPlan,
	getSession,
	getWeekOf,
	getTopicHistory,
	getTopicQueue,
	listSessions,
	logSession,
	planWeek,
	rescheduleWeek,
	setUsualWeekday,
	skipWeek,
	unskipWeek,
	updateSession,
	weekStartOf
} from './family-worship';

const OTHER_USER = { id: 'user-2', name: 'Other', email: 'other@example.com' };
// Tuesday 24 Nov 2026, 1:00 PM Vancouver (UTC-7). This week starts Monday 23 Nov.
const NOW = new Date('2026-11-24T20:00:00Z');
const TODAY = '2026-11-24';
const W0 = '2026-11-23';
const W1 = '2026-11-30';
const W2 = '2026-12-07';
const W3 = '2026-12-14';
const W4 = '2026-12-21';
const LAST_WEEK = '2026-11-16';

let db: Db;
const me = TEST_USER.id;

beforeEach(() => {
	db = buildTestDb();
	db.insert(schema.user)
		.values({ ...OTHER_USER, createdAt: NOW, updatedAt: NOW })
		.run();
});

function topic(title: string, userId = me) {
	return createTopic(
		db,
		userId,
		{ title, description: title, notes: null, scriptureReferences: null, publicationLinks: [] },
		{ now: NOW }
	);
}

const queue = (userId = me) => getTopicQueue(db, userId).map((t) => t.title);
const opts = { now: NOW };

function planTitles(weeks = 5) {
	return getPlan(db, me, { today: TODAY, weeks, lookbackWeeks: 0 }).map((row) => ({
		week: row.weekStart,
		planned: row.plannedTopic?.title ?? null,
		suggestion: row.suggestion?.title ?? null
	}));
}

function log(date: string, topicId: string, extra: Partial<Parameters<typeof logSession>[2]> = {}) {
	return logSession(db, me, { date, topicId, note: null, ...extra }, opts);
}

describe('weeks', () => {
	it('identifies a week by its Monday, using Pacific calendar dates', () => {
		expect(weekStartOf('2026-11-29')).toBe(W0); // Sunday belongs to the week before
		expect(weekStartOf('2026-11-30')).toBe(W1); // Monday starts a new week
	});

	it('shows each week on the Usual Weekday', async () => {
		expect(getPlan(db, me, { today: TODAY, weeks: 2, lookbackWeeks: 0 })).toMatchObject([
			{ weekStart: W0, date: '2026-11-25', isCurrent: true },
			{ weekStart: W1, date: '2026-12-02', isCurrent: false }
		]);

		await setUsualWeekday(db, me, 0); // Sunday ends the week
		expect(getPlan(db, me, { today: TODAY, weeks: 1, lookbackWeeks: 0 })[0]?.date).toBe(
			'2026-11-29'
		);
	});

	it('counts a session for the week of its app-time date, across the Sunday-Monday midnight', () => {
		const a = topic('Prayer');
		// 06:30 UTC Monday is still 23:30 Sunday in Vancouver (UTC-7).
		const lateSunday = new Date('2026-11-30T06:30:00Z');
		const earlyMonday = new Date('2026-11-30T07:30:00Z');

		const first = logSession(
			db,
			me,
			{ date: '2026-11-29', topicId: a.id, note: null },
			{ now: lateSunday }
		);
		expect(first.ok).toBe(true);
		// On Sunday night app time, Monday is still in the future.
		expect(
			logSession(db, me, { date: '2026-11-30', topicId: a.id, note: null }, { now: lateSunday })
		).toEqual({ ok: false, reason: 'future_date' });
		// An hour later it is Monday, a new week, so a second session is allowed.
		expect(
			logSession(db, me, { date: '2026-11-30', topicId: a.id, note: null }, { now: earlyMonday }).ok
		).toBe(true);
		expect(
			getHistory(db, me)
				.flatMap((m) => m.entries)
				.map((e) => e.date)
		).toEqual(['2026-11-30', '2026-11-29']);
	});
});

describe('planning', () => {
	it('sends a planned topic to the back of the queue; clearing returns it to the front', () => {
		const a = topic('Prayer');
		topic('Kindness');
		topic('Patience');

		expect(planWeek(db, me, W0, a.id, opts)).toEqual({ ok: true });
		expect(queue()).toEqual(['Kindness', 'Patience', 'Prayer']);

		expect(clearWeek(db, me, W0, opts)).toEqual({ ok: true });
		expect(queue()).toEqual(['Prayer', 'Kindness', 'Patience']);
		expect(planTitles(1)[0]?.planned).toBeNull();
	});

	it('changes a planned topic, returning the old one to the front', () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		topic('Patience');

		planWeek(db, me, W0, a.id, opts);
		planWeek(db, me, W0, b.id, opts);

		expect(planTitles(1)[0]?.planned).toBe('Kindness');
		expect(queue()).toEqual(['Prayer', 'Patience', 'Kindness']);
	});

	it('only returns a multi-week topic to the front when no later week still has it', () => {
		const a = topic('Prayer');
		topic('Kindness');

		planWeek(db, me, W0, a.id, opts);
		planWeek(db, me, W1, a.id, opts);
		expect(queue()).toEqual(['Kindness', 'Prayer']);

		clearWeek(db, me, W0, opts);
		expect(queue()).toEqual(['Kindness', 'Prayer']);

		clearWeek(db, me, W1, opts);
		expect(queue()).toEqual(['Prayer', 'Kindness']);
	});

	it('suggests the next unplanned topic for each empty week, without storing it', () => {
		const a = topic('Prayer');
		topic('Kindness');
		topic('Patience');
		topic('Faith');

		planWeek(db, me, W1, a.id, opts);

		expect(planTitles(4)).toEqual([
			{ week: W0, planned: null, suggestion: 'Kindness' },
			{ week: W1, planned: 'Prayer', suggestion: null },
			{ week: W2, planned: null, suggestion: 'Patience' },
			{ week: W3, planned: null, suggestion: 'Faith' }
		]);
		expect(db.select().from(schema.familyWorshipPlannedWeeks).all()).toHaveLength(1);
	});

	it('runs out of suggestions when every topic is planned', () => {
		const a = topic('Prayer');
		planWeek(db, me, W1, a.id, opts);

		expect(planTitles(2)[0]?.suggestion).toBeNull();
	});

	it('refuses a date that is not a week start, an archived or unknown topic, and a skipped week', () => {
		const a = topic('Prayer');

		expect(planWeek(db, me, '2026-11-24', a.id, opts)).toEqual({
			ok: false,
			reason: 'invalid_week'
		});
		expect(planWeek(db, me, W0, 'missing', opts)).toEqual({ ok: false, reason: 'not_found' });

		skipWeek(db, me, W0, null, opts);
		expect(planWeek(db, me, W0, a.id, opts)).toEqual({ ok: false, reason: 'week_skipped' });
	});

	it('lists recent past weeks that are unlogged, but not logged or skipped ones', () => {
		const a = topic('Prayer');
		planWeek(db, me, LAST_WEEK, a.id, opts);
		skipWeek(db, me, '2026-11-09', 'Assembly', opts);
		log('2026-11-04', a.id);

		const past = getPlan(db, me, { today: TODAY, weeks: 1, lookbackWeeks: 4 }).filter(
			(row) => row.isPast
		);

		expect(past.map((row) => [row.weekStart, row.plannedTopic?.title ?? null])).toEqual([
			['2026-10-26', null],
			[LAST_WEEK, 'Prayer']
		]);
		expect(past.every((row) => row.suggestion === null)).toBe(true);
	});
});

describe('logging sessions', () => {
	it('records the session, keeps the topic active and leaves the plan as it was', () => {
		const a = topic('Prayer');
		topic('Kindness');
		planWeek(db, me, W0, a.id, opts);

		const result = log(TODAY, a.id, { note: 'Read Matthew 6' });

		expect(result).toEqual({ ok: true, sessionId: expect.any(String) });
		expect(getWeekOf(db, me, TODAY)).toMatchObject({
			plannedTopic: { title: 'Prayer' },
			session: { date: TODAY, topicTitle: 'Prayer', note: 'Read Matthew 6' }
		});
		expect(queue()).toEqual(['Kindness', 'Prayer']);
	});

	it('plans the topic when the week had no plan', () => {
		const a = topic('Prayer');
		topic('Kindness');

		log(TODAY, a.id);

		expect(getWeekOf(db, me, TODAY).plannedTopic?.title).toBe('Prayer');
		expect(queue()).toEqual(['Kindness', 'Prayer']);
	});

	it('rejects a second session in the same week, pointing at the existing one', () => {
		const a = topic('Prayer');
		const first = log('2026-11-23', a.id);
		if (!first.ok) throw new Error('first log failed');

		expect(log(TODAY, a.id)).toEqual({
			ok: false,
			reason: 'week_has_session',
			sessionId: first.sessionId
		});
	});

	it('rewrites the plan when a different topic is logged, returning the planned one to the front', () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		topic('Patience');
		planWeek(db, me, W0, a.id, opts);

		log(TODAY, b.id);

		expect(getWeekOf(db, me, TODAY).plannedTopic?.title).toBe('Kindness');
		expect(queue()).toEqual(['Prayer', 'Patience', 'Kindness']);
	});

	it('asks for confirmation before logging into a Skipped Week, then removes the skip', () => {
		const a = topic('Prayer');
		skipWeek(db, me, W0, 'Illness', opts);

		expect(log(TODAY, a.id)).toEqual({ ok: false, reason: 'week_skipped' });
		expect(getWeekOf(db, me, TODAY).session).toBeNull();

		expect(log(TODAY, a.id, { confirmUnskip: true }).ok).toBe(true);
		expect(getWeekOf(db, me, TODAY)).toMatchObject({ skip: null, session: { topicId: a.id } });
	});

	it('refuses a future date and an archived or unknown topic', () => {
		const a = topic('Prayer');

		expect(log('2026-11-25', a.id)).toEqual({ ok: false, reason: 'future_date' });
		expect(log(TODAY, 'missing')).toEqual({ ok: false, reason: 'not_found' });
	});
});

describe('continue next week', () => {
	it('plans the same topic for next week when it is empty', () => {
		const a = topic('Prayer');
		topic('Kindness');

		log(TODAY, a.id, { continueNextWeek: true });

		expect(planTitles(2).map((row) => row.planned)).toEqual(['Prayer', 'Prayer']);
	});

	it('asks to replace or shift when next week holds a different topic, without writing anything', () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		planWeek(db, me, W1, b.id, opts);

		expect(log(TODAY, a.id, { continueNextWeek: true })).toEqual({
			ok: false,
			reason: 'next_week_conflict',
			topicTitle: 'Kindness'
		});
		expect(getWeekOf(db, me, TODAY).session).toBeNull();
	});

	it('replace: next week takes the topic and the replaced one goes to the front', () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		topic('Patience');
		planWeek(db, me, W1, b.id, opts);

		log(TODAY, a.id, { continueNextWeek: true, nextWeekConflict: 'replace' });

		expect(planTitles(3).map((row) => row.planned)).toEqual(['Prayer', 'Prayer', null]);
		expect(queue()).toEqual(['Kindness', 'Patience', 'Prayer']);
	});

	it('shift: every later Planned Week moves back one week, stepping over a Skipped Week', () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		const c = topic('Patience');
		planWeek(db, me, W1, b.id, opts);
		planWeek(db, me, W2, c.id, opts);
		skipWeek(db, me, W3, 'Assembly', opts);

		log(TODAY, a.id, { continueNextWeek: true, nextWeekConflict: 'shift' });

		expect(planTitles(5).map((row) => [row.week, row.planned])).toEqual([
			[W0, 'Prayer'],
			[W1, 'Prayer'],
			[W2, 'Kindness'],
			[W3, null],
			[W4, 'Patience']
		]);
	});

	it('refuses when next week is skipped', () => {
		const a = topic('Prayer');
		skipWeek(db, me, W1, null, opts);

		expect(log(TODAY, a.id, { continueNextWeek: true })).toEqual({
			ok: false,
			reason: 'next_week_skipped'
		});
	});
});

describe('editing and deleting sessions', () => {
	it('edits the note, and a new topic rewrites the plan', () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		const logged = log(TODAY, a.id);
		if (!logged.ok) throw new Error('log failed');

		expect(
			updateSession(db, me, logged.sessionId, { date: TODAY, topicId: b.id, note: 'Fixed' }, opts)
		).toEqual({ ok: true });

		expect(getWeekOf(db, me, TODAY)).toMatchObject({
			plannedTopic: { title: 'Kindness' },
			session: { topicTitle: 'Kindness', note: 'Fixed' }
		});
		expect(queue()).toEqual(['Prayer', 'Kindness']);
	});

	it('refuses moving a session into a week that already has one', () => {
		const a = topic('Prayer');
		log('2026-11-18', a.id);
		const thisWeek = log(TODAY, a.id);
		if (!thisWeek.ok) throw new Error('log failed');

		expect(
			updateSession(
				db,
				me,
				thisWeek.sessionId,
				{ date: '2026-11-17', topicId: a.id, note: null },
				opts
			)
		).toMatchObject({ ok: false, reason: 'week_has_session' });
	});

	it('deletes a session and leaves the plan', () => {
		const a = topic('Prayer');
		const logged = log(TODAY, a.id);
		if (!logged.ok) throw new Error('log failed');

		expect(deleteSession(db, me, logged.sessionId)).toEqual({ ok: true });
		expect(getWeekOf(db, me, TODAY)).toMatchObject({
			session: null,
			plannedTopic: { title: 'Prayer' }
		});
	});
});

describe('reading sessions', () => {
	it('lists sessions newest first, filtered by topic and capped by limit', () => {
		const a = topic('A');
		const b = topic('B');
		log('2026-11-04', a.id);
		log('2026-11-11', b.id);
		log('2026-11-18', a.id);

		expect(listSessions(db, me).map((s) => s.date)).toEqual([
			'2026-11-18',
			'2026-11-11',
			'2026-11-04'
		]);
		expect(listSessions(db, me, { topicId: a.id }).map((s) => s.date)).toEqual([
			'2026-11-18',
			'2026-11-04'
		]);
		expect(listSessions(db, me, { limit: 1 })).toHaveLength(1);
		expect(listSessions(db, OTHER_USER.id)).toEqual([]);
	});

	it("reads one session with its topic title, and not another user's", () => {
		const a = topic('A');
		const result = log('2026-11-18', a.id);
		if (!result.ok) throw new Error('expected a session');

		expect(getSession(db, me, result.sessionId)).toMatchObject({
			id: result.sessionId,
			date: '2026-11-18',
			topicId: a.id,
			topicTitle: 'A'
		});
		expect(getSession(db, OTHER_USER.id, result.sessionId)).toBeNull();
	});
});

describe('skipping weeks', () => {
	it('returns the planned topic to the front and leaves later weeks alone', () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		topic('Patience');
		planWeek(db, me, W0, a.id, opts);
		planWeek(db, me, W1, b.id, opts);

		expect(skipWeek(db, me, W0, 'Travel', opts)).toEqual({ ok: true });

		expect(planTitles(2).map((row) => row.planned)).toEqual([null, 'Kindness']);
		expect(getWeekOf(db, me, TODAY).skip).toEqual({ reason: 'Travel' });
		expect(queue()).toEqual(['Prayer', 'Patience', 'Kindness']);
	});

	it('can be undone', () => {
		skipWeek(db, me, W0, null, opts);
		expect(unskipWeek(db, me, W0)).toEqual({ ok: true });
		expect(getWeekOf(db, me, TODAY).skip).toBeNull();
	});

	it('refuses a week that already has a session', () => {
		const a = topic('Prayer');
		log(TODAY, a.id);

		expect(skipWeek(db, me, W0, null, opts)).toEqual({ ok: false, reason: 'week_has_session' });
	});
});

describe('rescheduling weeks', () => {
	const thisWeek = (userId = me) => getWeekOf(db, userId, TODAY);

	it('moves one week to another day of that week, with or without a planned topic', () => {
		expect(rescheduleWeek(db, me, W0, '2026-11-26', opts)).toEqual({ ok: true });

		expect(thisWeek()).toMatchObject({ date: '2026-11-26', rescheduled: true, plannedTopic: null });
	});

	it('keeps the planned topic and leaves other weeks on the Usual Weekday', () => {
		const a = topic('Prayer');
		planWeek(db, me, W0, a.id, opts);

		rescheduleWeek(db, me, W0, '2026-11-29', opts);

		expect(getPlan(db, me, { today: TODAY, weeks: 2, lookbackWeeks: 0 })).toMatchObject([
			{ weekStart: W0, date: '2026-11-29', rescheduled: true, plannedTopic: { title: 'Prayer' } },
			{ weekStart: W1, date: '2026-12-02', rescheduled: false }
		]);
	});

	it('allows a day earlier in the week than today', () => {
		expect(rescheduleWeek(db, me, W0, W0, opts)).toEqual({ ok: true });
		expect(thisWeek().date).toBe(W0);
	});

	it('moves an already rescheduled week again', () => {
		rescheduleWeek(db, me, W0, '2026-11-26', opts);
		rescheduleWeek(db, me, W0, '2026-11-27', opts);

		expect(thisWeek()).toMatchObject({ date: '2026-11-27', rescheduled: true });
	});

	it('refuses a date outside the week, and a weekStart that is not a Monday', () => {
		expect(rescheduleWeek(db, me, W0, '2026-11-30', opts)).toEqual({
			ok: false,
			reason: 'date_outside_week'
		});
		expect(rescheduleWeek(db, me, W0, '2026-11-22', opts)).toEqual({
			ok: false,
			reason: 'date_outside_week'
		});
		expect(rescheduleWeek(db, me, '2026-11-24', '2026-11-26', opts)).toEqual({
			ok: false,
			reason: 'invalid_week'
		});
		expect(thisWeek()).toMatchObject({ date: '2026-11-25', rescheduled: false });
	});

	it('refuses a week that already has a session', () => {
		const a = topic('Prayer');
		log(TODAY, a.id);

		expect(rescheduleWeek(db, me, W0, '2026-11-26', opts)).toEqual({
			ok: false,
			reason: 'week_has_session'
		});
	});

	it('returns to the Usual Weekday when cleared, or when moved to the Usual Weekday', async () => {
		rescheduleWeek(db, me, W0, '2026-11-26', opts);
		expect(clearReschedule(db, me, W0)).toEqual({ ok: true });
		expect(thisWeek()).toMatchObject({ date: '2026-11-25', rescheduled: false });

		rescheduleWeek(db, me, W0, '2026-11-26', opts);
		expect(rescheduleWeek(db, me, W0, '2026-11-25', opts)).toEqual({ ok: true });
		expect(thisWeek()).toMatchObject({ date: '2026-11-25', rescheduled: false });

		// Changing the Usual Weekday later doesn't resurrect the override.
		await setUsualWeekday(db, me, 4);
		expect(thisWeek()).toMatchObject({ date: '2026-11-26', rescheduled: false });
	});

	it("doesn't change the Usual Weekday", async () => {
		rescheduleWeek(db, me, W0, '2026-11-27', opts);
		expect(getPlan(db, me, { today: TODAY, weeks: 1, lookbackWeeks: 0 })[0]?.date).toBe(
			'2026-11-27'
		);
		await setUsualWeekday(db, me, 1);
		// The override is a date, so it stays put when the Usual Weekday changes.
		expect(thisWeek()).toMatchObject({ date: '2026-11-27', rescheduled: true });
		expect(getPlan(db, me, { today: TODAY, weeks: 2, lookbackWeeks: 0 })[1]?.date).toBe(W1);
	});

	it('is not marked as rescheduled once the Usual Weekday changes to its day', async () => {
		rescheduleWeek(db, me, W0, '2026-11-26', opts);
		await setUsualWeekday(db, me, 4); // Thursday

		expect(thisWeek()).toMatchObject({ date: '2026-11-26', rescheduled: false });
	});

	it('can be skipped; unskipping restores the rescheduled day', () => {
		rescheduleWeek(db, me, W0, '2026-11-26', opts);
		skipWeek(db, me, W0, null, opts);
		expect(thisWeek().skip).toEqual({ reason: null });

		unskipWeek(db, me, W0);
		expect(thisWeek()).toMatchObject({ date: '2026-11-26', rescheduled: true, skip: null });
	});

	it('is per user, and goes when the user is deleted', () => {
		rescheduleWeek(db, me, W0, '2026-11-26', opts);
		rescheduleWeek(db, OTHER_USER.id, W0, '2026-11-28', opts);
		expect(thisWeek().date).toBe('2026-11-26');
		expect(thisWeek(OTHER_USER.id).date).toBe('2026-11-28');

		db.delete(schema.user).where(eq(schema.user.id, OTHER_USER.id)).run();

		expect(db.select().from(schema.familyWorshipRescheduledWeeks).all()).toMatchObject([
			{ userId: me, weekStart: W0, date: '2026-11-26' }
		]);
	});
});

describe('overdue weeks', () => {
	// The Usual Weekday is Wednesday 25 Nov unless a test changes it.
	const THU = '2026-11-26';
	const overdue = (today: string) => getOverdueWeek(db, me, today);

	it('is overdue once the Scheduled Day has passed with no session and no skip', () => {
		const a = topic('Prayer');
		planWeek(db, me, W0, a.id, opts);

		expect(overdue(THU)).toMatchObject({
			weekStart: W0,
			date: '2026-11-25',
			plannedTopic: { title: 'Prayer' }
		});
	});

	it("isn't overdue before or on the Scheduled Day", () => {
		expect(overdue(TODAY)).toBeNull();
		expect(overdue('2026-11-25')).toBeNull();
	});

	it("isn't overdue once a session is logged", () => {
		const a = topic('Prayer');
		log(TODAY, a.id);

		expect(overdue(THU)).toBeNull();
	});

	it("isn't overdue in a Skipped Week", () => {
		skipWeek(db, me, W0, null, opts);

		expect(overdue(THU)).toBeNull();
	});

	it('clears when the week is rescheduled to today or a later day', () => {
		rescheduleWeek(db, me, W0, '2026-11-27', opts);
		expect(overdue(THU)).toBeNull();

		rescheduleWeek(db, me, W0, THU, opts);
		expect(overdue(THU)).toBeNull();
	});

	it('is overdue when the week is rescheduled to an earlier day that has passed', () => {
		expect(overdue(TODAY)).toBeNull();

		rescheduleWeek(db, me, W0, W0, opts);

		expect(overdue(TODAY)).toMatchObject({ weekStart: W0, date: W0, rescheduled: true });
	});

	it("doesn't count weeks before the current one", () => {
		// Last week's Wednesday passed unlogged: on Monday it is only unlogged, not overdue.
		expect(overdue(W1)).toBeNull();
		expect(overdue(LAST_WEEK)).toBeNull();
	});

	it('on a Monday, counts last week when its Scheduled Day was Sunday, as the Logging Reminder does', async () => {
		await setUsualWeekday(db, me, 0);

		expect(overdue(W1)).toMatchObject({ weekStart: W0, date: '2026-11-29' });
		// By Tuesday last week is just unlogged.
		expect(overdue('2026-12-01')).toBeNull();
	});
});

describe('history', () => {
	it("lists a topic's sessions with the count and last date", () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		log('2026-11-04', a.id);
		log('2026-11-11', b.id);
		log(TODAY, a.id);

		expect(getTopicHistory(db, me, a.id)).toMatchObject({
			topic: { title: 'Prayer' },
			count: 2,
			lastDate: TODAY,
			sessions: [{ date: TODAY }, { date: '2026-11-04' }]
		});
		expect(getTopicHistory(db, me, 'missing')).toBeNull();
	});

	it('groups sessions and Skipped Weeks by month, newest first, and filters by topic', () => {
		const a = topic('Prayer');
		const b = topic('Kindness');
		log('2026-10-28', a.id);
		skipWeek(db, me, '2026-11-02', 'Assembly', opts);
		log('2026-11-11', b.id);

		expect(
			getHistory(db, me).map((m) => [m.month, m.entries.map((e) => [e.kind, e.date])])
		).toEqual([
			[
				'2026-11',
				[
					['session', '2026-11-11'],
					['skip', '2026-11-04']
				]
			],
			['2026-10', [['session', '2026-10-28']]]
		]);
		expect(getHistory(db, me, { topicId: a.id }).flatMap((m) => m.entries)).toMatchObject([
			{ kind: 'session', topicTitle: 'Prayer' }
		]);
	});
});

describe('deleting topics', () => {
	it('refuses to delete a topic with sessions', () => {
		const a = topic('Prayer');
		log(TODAY, a.id);

		expect(deleteTopic(db, me, a.id)).toEqual({ ok: false, reason: 'has_sessions' });
	});

	it('deletes a topic that is only planned, with its Planned Weeks', () => {
		const a = topic('Prayer');
		planWeek(db, me, W1, a.id, opts);

		expect(deleteTopic(db, me, a.id)).toEqual({ ok: true });
		expect(db.select().from(schema.familyWorshipPlannedWeeks).all()).toEqual([]);
	});

	it('still lets a user with sessions be deleted', () => {
		const a = topic('Prayer');
		log(TODAY, a.id, { continueNextWeek: true });
		skipWeek(db, me, W2, null, opts);

		db.delete(schema.user).where(eq(schema.user.id, me)).run();

		expect(db.select().from(schema.familyWorshipSessions).all()).toEqual([]);
		expect(db.select().from(schema.familyWorshipTopics).all()).toEqual([]);
	});
});

describe('archiving topics', () => {
	it('clears the weeks an archived topic was planned for, so they get a suggestion', () => {
		const a = topic('Prayer');
		const b = topic('Love');
		planWeek(db, me, W0, a.id, opts);
		planWeek(db, me, W1, a.id, opts);

		expect(archiveTopic(db, me, a.id, opts)).toEqual({ ok: true });

		expect(planTitles(2)).toEqual([
			{ week: W0, planned: null, suggestion: 'Love' },
			{ week: W1, planned: null, suggestion: null }
		]);
		expect(log(TODAY, b.id)).toMatchObject({ ok: true });
	});

	it('clears an unlogged past week, so it can still be logged late', () => {
		const a = topic('Prayer');
		const b = topic('Love');
		planWeek(db, me, LAST_WEEK, a.id, opts);

		archiveTopic(db, me, a.id, opts);

		expect(db.select().from(schema.familyWorshipPlannedWeeks).all()).toEqual([]);
		expect(log('2026-11-18', b.id)).toMatchObject({ ok: true });
	});

	it('keeps the plan of a week that already has a session', () => {
		const a = topic('Prayer');
		log(TODAY, a.id);

		archiveTopic(db, me, a.id, opts);

		const [week] = getPlan(db, me, { today: TODAY, weeks: 1, lookbackWeeks: 0 });
		expect(week?.plannedTopic?.title).toBe('Prayer');
		expect(week?.session?.topicTitle).toBe('Prayer');
	});
});

describe('records are per user', () => {
	it("never plans, logs or edits with another user's topics or sessions", () => {
		const mine = topic('Prayer');
		const theirs = topic('Kindness', OTHER_USER.id);
		const theirSession = logSession(
			db,
			OTHER_USER.id,
			{ date: TODAY, topicId: theirs.id, note: null },
			opts
		);
		if (!theirSession.ok) throw new Error('log failed');

		expect(planWeek(db, me, W0, theirs.id, opts)).toEqual({ ok: false, reason: 'not_found' });
		expect(log(TODAY, theirs.id)).toEqual({ ok: false, reason: 'not_found' });
		expect(
			updateSession(
				db,
				me,
				theirSession.sessionId,
				{ date: TODAY, topicId: mine.id, note: null },
				opts
			)
		).toEqual({ ok: false, reason: 'not_found' });
		expect(deleteSession(db, me, theirSession.sessionId)).toEqual({
			ok: false,
			reason: 'not_found'
		});

		// Their week having a session doesn't block mine.
		expect(log(TODAY, mine.id).ok).toBe(true);
		expect(getHistory(db, me).flatMap((m) => m.entries)).toHaveLength(1);
		expect(getWeekOf(db, OTHER_USER.id, TODAY).session?.topicTitle).toBe('Kindness');
	});
});
