import { redirect } from '@sveltejs/kit';

import { getMondayOf, parseIsoDate, todayInAppTimeZone } from '#lib/dates.js';
import { weekStartDateSchema } from '#lib/schemas/mealPlan.js';

/** The Monday of the week it is in `APP_TIME_ZONE`. */
export function currentWeek(now: Date = new Date()): string {
	return getMondayOf(todayInAppTimeZone(now));
}

/** Anything but a Monday redirects, so arbitrary strings never become meal-plan keys. */
export function resolveWeekStartDate(url: URL): string {
	const week = url.searchParams.get('week');
	if (week === null) return currentWeek();
	if (weekStartDateSchema.safeParse(week).success) return week;

	const date = parseIsoDate(week);
	if (date) throw redirect(302, `${url.pathname}?week=${getMondayOf(date)}`);
	throw redirect(302, url.pathname);
}
