import { afterEach, describe, expect, it, vi } from 'vitest';

import { weekdayIndex, todayInAppTimeZone } from '../../lib/dates';
import { currentWeek } from '../../lib/server/week';

const env = vi.hoisted(() => ({ timeZone: 'America/Vancouver' }));
vi.mock('$app/env/public', () => ({
	get APP_TIME_ZONE() {
		return env.timeZone;
	}
}));

// Instants are in UTC, so these pass or fail the same way whatever zone the tests run in.
describe('currentWeek', () => {
	afterEach(() => {
		env.timeZone = 'America/Vancouver';
		vi.useRealTimers();
	});

	it.each([
		['Monday', '2026-06-15T16:00:00Z', '2026-06-15'],
		['Wednesday', '2026-06-18T01:00:00Z', '2026-06-15'],
		['Sunday afternoon, already Monday in UTC', '2026-06-22T00:30:00Z', '2026-06-15'],
		['the last second of Sunday', '2026-06-22T06:59:59Z', '2026-06-15'],
		['the first second of Monday', '2026-06-22T07:00:00Z', '2026-06-22'],
		['a day across a month boundary', '2026-10-01T19:00:00Z', '2026-09-28'],
		['a day across a year boundary', '2027-01-02T20:00:00Z', '2026-12-28']
	])('returns the Monday for %s', (_, now, monday) => {
		expect(currentWeek(new Date(now))).toBe(monday);
	});

	it('follows APP_TIME_ZONE', () => {
		env.timeZone = 'Asia/Tokyo';
		expect(currentWeek(new Date('2026-06-21T14:59:59Z'))).toBe('2026-06-15');
		expect(currentWeek(new Date('2026-06-21T15:00:00Z'))).toBe('2026-06-22');
	});

	it('defaults to now', () => {
		vi.useFakeTimers({ now: new Date('2026-06-22T00:30:00Z') });
		expect(currentWeek()).toBe('2026-06-15');
		expect(weekdayIndex(todayInAppTimeZone())).toBe(6);
	});
});
