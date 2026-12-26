import { APP_TIME_ZONE } from '$app/env/public';

// Local date components only: `toISOString()` converts to UTC and can shift a local-midnight date
// to another day.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toLocalIsoDate(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

/**
 * Local midnight on the calendar day it is in `APP_TIME_ZONE`, so the other helpers here work on it.
 * The server runs in UTC, where the next day starts in the afternoon or evening Pacific time.
 */
export function todayInAppTimeZone(now: Date = new Date()): Date {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: APP_TIME_ZONE,
		year: 'numeric',
		month: 'numeric',
		day: 'numeric'
	}).formatToParts(now);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((p) => p.type === type)?.value);
	return new Date(part('year'), part('month') - 1, part('day'));
}

export function parseIsoDate(value: string): Date | null {
	const match = ISO_DATE.exec(value);
	if (!match) return null;
	const [year, month, day] = match.slice(1).map(Number);
	const date = new Date(year, month - 1, day);
	// Rejects rollovers like 2026-02-30 → March 2.
	if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
		return null;
	}
	return date;
}

export function getMondayOf(date: Date): string {
	const dayOfWeek = date.getDay(); // 0=Sun, 1=Mon, …, 6=Sat
	const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
	monday.setDate(monday.getDate() + (dayOfWeek === 0 ? -6 : 1 - dayOfWeek));
	return toLocalIsoDate(monday);
}

export function addWeeks(isoDate: string, weeks: number): string {
	const date = parseIsoDate(isoDate);
	if (!date) throw new Error(`Invalid ISO date: ${isoDate}`);
	date.setDate(date.getDate() + weeks * 7);
	return toLocalIsoDate(date);
}

export function weekdayIndex(date: Date): number {
	return (date.getDay() + 6) % 7;
}
