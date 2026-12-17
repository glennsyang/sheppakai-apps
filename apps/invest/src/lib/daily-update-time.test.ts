import { describe, expect, it } from 'vitest';

import { dailyUpdateCron, dailyUpdateDue, formatHour } from './daily-update-time';

const VANCOUVER = 'America/Vancouver';
const TORONTO = 'America/Toronto';

const due = (
	now: string,
	options: { hour?: number; timeZone?: string; lastStartedAt?: string; force?: boolean } = {}
) =>
	dailyUpdateDue({
		now: new Date(now),
		hour: options.hour ?? 20,
		timeZone: options.timeZone ?? VANCOUVER,
		lastStartedAt: options.lastStartedAt ? new Date(options.lastStartedAt) : undefined,
		force: options.force ?? false
	});

describe('dailyUpdateDue in America/Vancouver (fixed UTC-7)', () => {
	it('runs at 8 pm, which is 03:00 UTC in winter', () => {
		expect(due('2027-01-15T03:05:00Z')).toEqual({ due: true });
	});

	it('runs at 8 pm, which is 03:00 UTC in summer', () => {
		expect(due('2027-07-01T03:05:00Z')).toEqual({ due: true });
	});

	it('waits before the saved hour', () => {
		expect(due('2027-01-15T02:05:00Z')).toEqual({ due: false, reason: 'notYet' });
	});

	it('waits after midnight, before the saved hour comes round again', () => {
		expect(due('2027-01-15T07:05:00Z', { lastStartedAt: '2027-01-14T03:05:00Z' })).toEqual({
			due: false,
			reason: 'notYet'
		});
	});

	it('runs a trigger hours late when the day has had no run', () => {
		// 11:05 pm, three hours after the saved 8 pm; yesterday's run doesn't count.
		expect(due('2027-01-16T06:05:00Z', { lastStartedAt: '2027-01-15T03:05:00Z' })).toEqual({
			due: true
		});
	});

	it('does not run twice in one day', () => {
		expect(due('2027-01-15T04:05:00Z', { lastStartedAt: '2027-01-15T03:05:00Z' })).toEqual({
			due: false,
			reason: 'alreadyRan',
			fillsSlot: false
		});
	});

	it('counts a forced run earlier the same day as that day’s run, and fills its slot', () => {
		// Forced at 10 am; the 8 pm trigger then runs nothing but checks in for the 8 pm slot.
		expect(due('2027-01-15T03:05:00Z', { lastStartedAt: '2027-01-14T17:00:00Z' })).toEqual({
			due: false,
			reason: 'alreadyRan',
			fillsSlot: true
		});
	});

	it('fills the slot only in the saved hour, so later triggers send nothing', () => {
		expect(due('2027-01-15T04:05:00Z', { lastStartedAt: '2027-01-14T17:00:00Z' })).toEqual({
			due: false,
			reason: 'alreadyRan',
			fillsSlot: false
		});
	});

	it('runs a forced call at any hour, even after today’s run', () => {
		expect(
			due('2027-01-14T17:00:00Z', { force: true, lastStartedAt: '2027-01-14T16:00:00Z' })
		).toEqual({ due: true });
	});

	it('waits for a changed hour when today has not run yet', () => {
		expect(due('2027-01-15T03:05:00Z', { hour: 22 })).toEqual({ due: false, reason: 'notYet' });
		expect(due('2027-01-15T05:05:00Z', { hour: 22 })).toEqual({ due: true });
	});
});

describe('dailyUpdateDue across a DST change (America/Toronto)', () => {
	it('runs at 8 pm EST, 01:00 UTC, before the change', () => {
		// 2026-03-08 is the change; the evening before is still EST (UTC-5).
		expect(due('2026-03-08T00:05:00Z', { timeZone: TORONTO })).toEqual({
			due: false,
			reason: 'notYet'
		});
		expect(due('2026-03-08T01:05:00Z', { timeZone: TORONTO })).toEqual({ due: true });
	});

	it('runs at 8 pm EDT, 00:00 UTC, after the change', () => {
		expect(due('2026-03-08T23:05:00Z', { timeZone: TORONTO })).toEqual({
			due: false,
			reason: 'notYet'
		});
		expect(due('2026-03-09T00:05:00Z', { timeZone: TORONTO })).toEqual({ due: true });
	});

	it('takes the day from the zone, not UTC', () => {
		// 8 pm EDT on Mar 8 ran; 9 pm EDT is 01:05 UTC on Mar 9, still Mar 8 in Toronto.
		expect(
			due('2026-03-09T01:05:00Z', { timeZone: TORONTO, lastStartedAt: '2026-03-09T00:05:00Z' })
		).toEqual({ due: false, reason: 'alreadyRan', fillsSlot: false });
	});
});

describe('dailyUpdateCron', () => {
	it('is the saved hour, every day', () => {
		expect(dailyUpdateCron(20)).toBe('0 20 * * *');
	});
});

describe('formatHour', () => {
	it('reads as a clock hour', () => {
		expect(formatHour(18)).toBe('6 pm');
		expect(formatHour(23)).toBe('11 pm');
	});
});
