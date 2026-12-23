import { redirect } from '@sveltejs/kit';

import { getMondayOf, parseIsoDate } from '#lib/dates.js';
import { weekStartDateSchema } from '#lib/schemas/mealPlan.js';

/** Local date components, so a local-midnight date never shifts a day via UTC. */
export function currentWeek(today: Date = new Date()): string {
	return getMondayOf(today);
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
