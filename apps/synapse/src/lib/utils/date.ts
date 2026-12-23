// `new Date('2026-02-09')` parses as UTC midnight, which is the day before in Pacific time, so
// parse dates as local and format timestamps in the app time zone.

import { APP_TIME_ZONE } from '$app/env/public';
import { parseDateTime } from '@internationalized/date';

const appDateFormatter = new Intl.DateTimeFormat('en-US', {
	timeZone: APP_TIME_ZONE,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit'
});

const appTodayLabelFormatter = new Intl.DateTimeFormat('en-US', {
	timeZone: APP_TIME_ZONE,
	weekday: 'long',
	month: 'long',
	day: 'numeric'
});

function formatDateParts(date: Date, formatter: Intl.DateTimeFormat): string {
	const parts = formatter.formatToParts(date);
	const year = parts.find((part) => part.type === 'year')?.value;
	const month = parts.find((part) => part.type === 'month')?.value;
	const day = parts.find((part) => part.type === 'day')?.value;

	if (!year || !month || !day) {
		throw new Error('Unable to format date parts');
	}

	return `${year}-${month}-${day}`;
}

function parseLocalDate(dateString: string): Date {
	const [year, month, day] = dateString.split('-').map(Number);
	return new Date(year, month - 1, day);
}

export function formatDateLong(dateString: string): string {
	const date = parseLocalDate(dateString);
	return date.toLocaleDateString('en-US', {
		weekday: 'long',
		year: 'numeric',
		month: 'long',
		day: 'numeric'
	});
}

export function formatDateMedium(dateString: string): string {
	const date = parseLocalDate(dateString);
	return date.toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	});
}

export function formatDateShort(dateString: string): string {
	const date = parseLocalDate(dateString);
	return date.toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		year: 'numeric'
	});
}

export function formatMonthDay(dateString: string): string {
	const date = parseLocalDate(dateString);
	return date.toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric'
	});
}

type DateDisplayFormat = 'long' | 'medium' | 'short' | 'monthDay';

function formatDateByStyle(dateString: string, format: DateDisplayFormat): string {
	switch (format) {
		case 'long':
			return formatDateLong(dateString);
		case 'medium':
			return formatDateMedium(dateString);
		case 'short':
			return formatDateShort(dateString);
		case 'monthDay':
			return formatMonthDay(dateString);
	}
}

export function getRelativeDateLabel(
	dateString: string,
	today: string = getTodayString()
): 'Yesterday' | 'Today' | 'Tomorrow' | null {
	switch (calendarDaysBetween(today, dateString)) {
		case -1:
			return 'Yesterday';
		case 0:
			return 'Today';
		case 1:
			return 'Tomorrow';
		default:
			return null;
	}
}

interface HeuristicDateOptions {
	today?: string;
	fallback?: DateDisplayFormat;
	includeAbsoluteDate?: boolean;
}

export function formatDateHeuristic(
	dateString: string,
	{
		today = getTodayString(),
		fallback = 'medium',
		includeAbsoluteDate = false
	}: HeuristicDateOptions = {}
): string {
	const relativeLabel = getRelativeDateLabel(dateString, today);

	if (!relativeLabel) {
		return formatDateByStyle(dateString, fallback);
	}

	if (includeAbsoluteDate) {
		return `${relativeLabel} · ${formatDateByStyle(dateString, fallback)}`;
	}

	return relativeLabel;
}

export function formatTodayLabel(referenceDate: Date = new Date()): string {
	return appTodayLabelFormatter.format(referenceDate);
}

export function getTodayString(referenceDate: Date = new Date()): string {
	return formatDateParts(referenceDate, appDateFormatter);
}

export function getCurrentTimeString(referenceDate: Date = new Date()): string {
	return toAppDatetimeLocal(referenceDate).slice(11, 16);
}

export function parseLocalDateString(dateString: string): Date {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);

	if (!match) {
		throw new Error(`Invalid local date string: ${dateString}`);
	}

	const [, year, month, day] = match;
	return new Date(Number(year), Number(month) - 1, Number(day));
}

export function toLocalDateString(date: Date): string {
	return date.toLocaleDateString('en-CA');
}

export function addDaysToDateString(dateString: string, days: number): string {
	const date = parseLocalDateString(dateString);
	date.setDate(date.getDate() + days);
	return toLocalDateString(date);
}

export function getDateRange(startDate: string, endDate: string): string[] {
	const range: string[] = [];
	let currentDate = startDate;

	while (currentDate <= endDate) {
		range.push(currentDate);
		currentDate = addDaysToDateString(currentDate, 1);
	}

	return range;
}

export function getStartOfMonth(dateString: string = getTodayString()): string {
	const date = parseLocalDateString(dateString);
	date.setDate(1);
	return toLocalDateString(date);
}

export function getStartOfQuarter(dateString: string = getTodayString()): string {
	const date = parseLocalDateString(dateString);
	const quarterStartMonth = Math.floor(date.getMonth() / 3) * 3;
	date.setMonth(quarterStartMonth, 1);
	return toLocalDateString(date);
}

export function getStartOfWeek(dateString: string = getTodayString()): string {
	const date = parseLocalDateString(dateString);
	const mondayOffset = (date.getDay() + 6) % 7;
	date.setDate(date.getDate() - mondayOffset);
	return toLocalDateString(date);
}

export function getWeekDates(weekStart: string): string[] {
	return Array.from({ length: 7 }, (_, index) => addDaysToDateString(weekStart, index));
}

export function getRollingDateRange(endDate: string, dayCount: number): string[] {
	return Array.from({ length: dayCount }, (_, index) =>
		addDaysToDateString(endDate, index - dayCount + 1)
	);
}

export function formatTimestampLong(timestamp: Date | string): string {
	const date = new Date(timestamp);
	return date.toLocaleString('en-US', {
		timeZone: APP_TIME_ZONE,
		month: 'short',
		day: 'numeric',
		year: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	});
}

export function formatTimestampMedium(timestamp: Date | string): string {
	const date = new Date(timestamp);
	return date.toLocaleString('en-US', {
		timeZone: APP_TIME_ZONE,
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	});
}

export function formatTimestampShort(timestamp: Date | string): string {
	const date = new Date(timestamp);
	return date.toLocaleDateString('en-US', {
		timeZone: APP_TIME_ZONE,
		month: 'short',
		day: 'numeric',
		year: 'numeric'
	});
}

export function formatTimestampDateHeuristic(
	timestamp: Date | string,
	options: HeuristicDateOptions = {}
): string {
	const dateString = formatDateParts(new Date(timestamp), appDateFormatter);
	return formatDateHeuristic(dateString, options);
}

export function formatTimeFromTimestamp(timestamp: Date | string): string {
	const date = new Date(timestamp);
	return date.toLocaleTimeString('en-US', {
		timeZone: APP_TIME_ZONE,
		hour: 'numeric',
		minute: '2-digit'
	});
}

const appDatetimeLocalFormatter = new Intl.DateTimeFormat('en-US', {
	timeZone: APP_TIME_ZONE,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23'
});

const EXPLICIT_OFFSET_PATTERN = /(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Wall-clock time in the app time zone, never the server's, unless the string has an explicit
 * offset.
 */
export function parseAppDateTime(value: string): Date {
	const date = EXPLICIT_OFFSET_PATTERN.test(value)
		? new Date(value)
		: parseDateTime(value).toDate(APP_TIME_ZONE);

	if (Number.isNaN(date.getTime())) {
		throw new Error(`Invalid datetime string: ${value}`);
	}

	return date;
}

export function isValidAppDateTime(value: string): boolean {
	try {
		parseAppDateTime(value);
		return true;
	} catch {
		return false;
	}
}

export function toAppDatetimeLocal(timestamp: Date | string = new Date()): string {
	const parts = appDatetimeLocalFormatter.formatToParts(new Date(timestamp));
	const get = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((part) => part.type === type)?.value;
	return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function formatTime12Hour(timeString: string): string {
	const [hour, minute] = timeString.split(':').map(Number);
	const date = new Date();
	date.setHours(hour, minute);
	return date.toLocaleTimeString('en-US', {
		hour: 'numeric',
		minute: '2-digit'
	});
}

type DateUrgencyStatus = 'overdue' | 'today' | 'upcoming';

export function getDateUrgencyStatus(
	dateString: string | null | undefined,
	today: string = getTodayString()
): DateUrgencyStatus | null {
	if (!dateString) {
		return null;
	}

	if (dateString < today) {
		return 'overdue';
	}

	if (dateString === today) {
		return 'today';
	}

	return 'upcoming';
}

/** 0 = Monday … 6 = Sunday. UTC arithmetic, so the server's time zone can't shift it. */
export function getISODayOfWeek(dateString: string): number {
	const [year, month, day] = dateString.split('-').map(Number);
	return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/** UTC arithmetic, so a DST change can't cause an off-by-one. */
export function calendarDaysBetween(startDate: string, endDate: string): number {
	const MS_PER_DAY = 1000 * 60 * 60 * 24;
	const [sy, sm, sd] = startDate.split('-').map(Number);
	const [ey, em, ed] = endDate.split('-').map(Number);
	return Math.floor((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / MS_PER_DAY);
}

export const daysOfWeek = [
	{ id: 0, name: 'Sunday', shortName: 'Sun' },
	{ id: 1, name: 'Monday', shortName: 'Mon' },
	{ id: 2, name: 'Tuesday', shortName: 'Tue' },
	{ id: 3, name: 'Wednesday', shortName: 'Wed' },
	{ id: 4, name: 'Thursday', shortName: 'Thu' },
	{ id: 5, name: 'Friday', shortName: 'Fri' },
	{ id: 6, name: 'Saturday', shortName: 'Sat' }
];
