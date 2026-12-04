import { APP_TIME_ZONE } from '$app/env/public';

/**
 * Formats a stored `YYYY-MM-DD` or `YYYY-MM-DD HH:MM:SS` timestamp (or an ISO string) as
 * `MMM DD, YYYY` in local time, e.g. `Feb 01, 2026`.
 */
export function formatLocalTimestamp(timestamp: string): string {
	// Date-only strings (YYYY-MM-DD) are parsed as UTC midnight by JS, which shifts the date
	// back one day in negative-offset timezones (e.g. PST). Appending T00:00:00 forces local parsing.
	const normalized =
		timestamp.length === 10 ? `${timestamp}T00:00:00` : timestamp.replace(' ', 'T');
	const date = new Date(normalized);

	const month = date.toLocaleString('en-US', { month: 'short' });
	const day = String(date.getDate()).padStart(2, '0');
	return `${month} ${day}, ${date.getFullYear()}`;
}

/** Today as `YYYY-MM-DD` in the app time zone (`APP_TIME_ZONE`), whatever the server's own zone. */
export function todayInAppTimeZone(now: Date = new Date()): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(now);
}

/** A moment as e.g. `Dec 3, 2026, 7:04 p.m.` in the app time zone, the same on server and client. */
export function formatAppDateTime(moment: Date): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: APP_TIME_ZONE,
		dateStyle: 'medium',
		timeStyle: 'short'
	}).format(moment);
}
