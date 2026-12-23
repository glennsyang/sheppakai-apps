import { APP_TIME_ZONE } from '$app/env/public';

export function formatLocalTimestamp(timestamp: string): string {
	// A date-only string parses as UTC midnight, a day early west of UTC; T00:00:00 forces local
	// parsing.
	const normalized =
		timestamp.length === 10 ? `${timestamp}T00:00:00` : timestamp.replace(' ', 'T');
	const date = new Date(normalized);

	const month = date.toLocaleString('en-US', { month: 'short' });
	const day = String(date.getDate()).padStart(2, '0');
	return `${month} ${day}, ${date.getFullYear()}`;
}

export function todayInAppTimeZone(now: Date = new Date()): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(now);
}

export function formatAppDateTime(moment: Date): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: APP_TIME_ZONE,
		dateStyle: 'medium',
		timeStyle: 'short'
	}).format(moment);
}

export function daysBetween(from: string, to: string): number {
	return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}

const daysAgo = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** A later day is `today`: a page left open past midnight still has yesterday's `today`. */
export function formatDaysAgo(day: string, today: string): string {
	return daysAgo.format(-Math.max(0, daysBetween(day, today)), 'day');
}
