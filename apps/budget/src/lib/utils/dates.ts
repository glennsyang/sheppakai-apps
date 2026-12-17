// Entry dates are stored as local timestamps (YYYY-MM-DD HH:MM:SS) with no UTC conversion; the
// created_at / updated_at audit columns are still SQLite's current_timestamp (UTC).

import { APP_TIME_ZONE } from '$app/env/public';

type PeriodProgressKind = 'month' | 'year';
type PeriodProgressStatus = 'past' | 'current' | 'future';
type PeriodProgressUnit = 'day' | 'month';

interface PeriodProgress {
	kind: PeriodProgressKind;
	elapsedUnits: number;
	totalUnits: number;
	percentage: number;
	status: PeriodProgressStatus;
	unit: PeriodProgressUnit;
}

/** A date input's YYYY-MM-DD with the current local time: "2026-02-01 15:45:32". */
export function formatDateForStorage(dateString: string): string {
	const now = new Date();
	const datePart = dateString;
	const hours = padMonth(String(now.getHours()));
	const minutes = padMonth(String(now.getMinutes()));
	const seconds = padMonth(String(now.getSeconds()));
	return `${datePart} ${hours}:${minutes}:${seconds}`;
}

/** "2026-02-01 15:45:32" → "2026-02-01", for date inputs. */
export function extractDateFromTimestamp(timestamp: string): string {
	return timestamp.split(' ')[0];
}

/** "2026-02-01 15:45:32" → "Feb 01, 2026". */
export function formatLocalTimestamp(timestamp: string, format: string = 'MMM DD, YYYY'): string {
	// Date-only strings (YYYY-MM-DD) are parsed as UTC midnight by JS, which shifts the date
	// back one day in negative-offset timezones (e.g. PST). Appending T00:00:00 forces local parsing.
	const normalized =
		timestamp.length === 10 ? `${timestamp}T00:00:00` : timestamp.replace(' ', 'T');
	const date = new Date(normalized);

	if (format === 'MMM DD, YYYY') {
		const month = date.toLocaleString('en-US', { month: 'short' });
		const day = padMonth(String(date.getDate()));
		const year = date.getFullYear();
		return `${month} ${day}, ${year}`;
	}

	return date.toLocaleString('en-US');
}

/** A day heading for grouped lists: "Mon, Feb 9", with the year when it isn't this year. */
export function formatDayHeading(timestamp: string, now: Date = new Date()): string {
	const normalized =
		timestamp.length === 10 ? `${timestamp}T00:00:00` : timestamp.replace(' ', 'T');
	const date = new Date(normalized);
	return date.toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' })
	});
}

/** A month (1-12) as YYYY-MM-DD bounds: month=2, year=2026 → 2026-02-01 to 2026-02-28. */
export function getMonthDateRange(month: number, year: number) {
	const startDate = `${year}-${padMonth(String(month))}-01`;

	const nextMonth = month === 12 ? 1 : month + 1;
	const nextYear = month === 12 ? year + 1 : year;
	const lastDay = new Date(nextYear, nextMonth - 1, 0).getDate();
	const endDate = `${year}-${padMonth(String(month))}-${padMonth(String(lastDay))}`;

	return { startDate, endDate };
}

export function getYearDateRange(year: number) {
	const startDate = `${year}-01-01`;
	const endDate = `${year}-12-31`;

	return { startDate, endDate };
}

/**
 * Keep the rows whose `date` falls within [startDate, endDate], both inclusive.
 * Compares the YYYY-MM-DD part only, matching the `date(col) >= date(start)` /
 * `date(col) <= date(end)` bounds the queries use, so a month can be derived in
 * memory from an already-loaded year instead of a second query.
 */
export function filterByDateRange<T extends { date: string }>(
	rows: T[],
	startDate: string,
	endDate: string
): T[] {
	return rows.filter((row) => {
		const day = row.date.slice(0, 10);
		return day >= startDate && day <= endDate;
	});
}

/** Today as YYYY-MM-DD in the runtime's local time zone, for date input defaults. */
export function getTodayDate(): string {
	const now = new Date();
	const year = now.getFullYear();
	const month = padMonth(String(now.getMonth() + 1));
	const day = padMonth(String(now.getDate()));
	return `${year}-${month}-${day}`;
}

/** "14:30" or "14:30:00" → "2:30 PM"; null when missing or invalid. */
export function formatTime12h(time: string | null | undefined): string | null {
	if (!time) return null;

	const parts = time.split(':');
	if (parts.length !== 2 && parts.length !== 3) return null;
	const [hourPart, minutePart] = parts;
	const h = Number(hourPart);
	const m = Number(minutePart);
	if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
	if (!Number.isInteger(h) || !Number.isInteger(m)) return null;
	if (h < 0 || h > 23 || m < 0 || m > 59) return null;

	const ampm = h >= 12 ? 'PM' : 'AM';
	const h12 = h % 12 || 12;
	return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

/** Pads a number to two digits: 3 → "03". */
export function padMonth(month: number | string): string {
	return month.toString().padStart(2, '0');
}

/** A month as a `YYYY-MM` key. Keys sort and compare correctly as strings. */
export function toMonthKey(month: number, year: number): string {
	return `${year}-${padMonth(month)}`;
}

/** The first instant of a `YYYY-MM` month, in UTC (how charts place months). */
export function monthKeyToUtcDate(monthKey: string): Date {
	const [year, month] = monthKey.split('-').map(Number);
	return new Date(Date.UTC(year, month - 1, 1));
}

/** A UTC month start (see `monthKeyToUtcDate`) back to its `YYYY-MM` key. */
export function utcDateToMonthKey(date: Date): string {
	return toMonthKey(date.getUTCMonth() + 1, date.getUTCFullYear());
}

/**
 * Year, month and day of a date in the app time zone (`APP_TIME_ZONE`), whatever the server's or
 * browser's own time zone.
 */
function getAppDateParts(date: Date = new Date()): {
	year: number;
	month: number;
	day: number;
} {
	const formatter = new Intl.DateTimeFormat('en-US', {
		timeZone: APP_TIME_ZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	});
	const parts = formatter.formatToParts(date);
	const partMap = new Map(parts.map((part) => [part.type, part.value]));

	return {
		year: Number(partMap.get('year')),
		month: Number(partMap.get('month')),
		day: Number(partMap.get('day'))
	};
}

/**
 * Get the current month/year as observed in the app time zone, so the
 * month rolls over at local midnight rather than midnight UTC or the
 * server/browser's own local timezone.
 */
export function getCurrentAppMonthYear(date: Date = new Date()): {
	month: number;
	year: number;
} {
	const { month, year } = getAppDateParts(date);
	return { month, year };
}

/** The current month in the app time zone, as a `YYYY-MM` key. */
export function currentMonthKey(now: Date = new Date()): string {
	return getAppTodayDate(now).slice(0, 7);
}

/** Today's date (YYYY-MM-DD) as observed in the app time zone. */
export function getAppTodayDate(date: Date = new Date()): string {
	const { year, month, day } = getAppDateParts(date);
	return `${year}-${padMonth(month)}-${padMonth(day)}`;
}

/** A `month` search param: whole numbers 1-12 only ("3abc" and "13" get `fallback`). */
export function parseMonthParam(value: string | null, fallback: number): number {
	if (value === null || !/^\d{1,2}$/.test(value)) return fallback;
	const month = Number(value);
	return month >= 1 && month <= 12 ? month : fallback;
}

/** A `year` search param: four digits, 1900 or later ("99" gets `fallback`). */
export function parseYearParam(value: string | null, fallback: number): number {
	if (value === null || !/^\d{4}$/.test(value)) return fallback;
	const year = Number(value);
	return year >= 1900 ? year : fallback;
}

/** First year the app holds data for; the year pickers start here. */
const FIRST_DATA_YEAR = 2025;

/**
 * Years for a year picker, newest first: `firstYear` through the current year (app time zone), plus
 * `selectedYear` when it falls outside that range (e.g. a hand-typed `?year=`), so the picker
 * always contains the year it is showing. Grows on its own each January.
 *
 * Example: firstYear=2025, today in 2027 → [2027, 2026, 2025]
 */
export function getYearOptions(
	selectedYear?: number,
	firstYear: number = FIRST_DATA_YEAR,
	referenceDate: Date = new Date()
): number[] {
	const { year: currentYear } = getCurrentAppMonthYear(referenceDate);
	const years = new Set<number>();
	for (let year = currentYear; year >= firstYear; year--) years.add(year);
	if (selectedYear !== undefined) years.add(selectedYear);
	return [...years].sort((a, b) => b - a);
}

/**
 * `?month=&year=` from the URL. A missing or invalid value falls back to the current month or
 * year in the app time zone.
 */
export function getMonthYearFromUrl(url: URL): { month: number; year: number } {
	const current = getCurrentAppMonthYear();

	return {
		month: parseMonthParam(url.searchParams.get('month'), current.month),
		year: parseYearParam(url.searchParams.get('year'), current.year)
	};
}

/** `getMonthYearFromUrl` plus that month's `startDate` and `endDate`. */
export function getMonthRangeFromUrl(url: URL) {
	const { month, year } = getMonthYearFromUrl(url);
	const { startDate, endDate } = getMonthDateRange(month, year);

	return { month, year, startDate, endDate };
}

/**
 * Date ranges for the last `count` months, oldest first, ending with the current month: on
 * Jan 30, 2026, count=6 gives Aug 2025 through Jan 2026.
 */
export function getPreviousMonthsRange(count: number) {
	const { year: currentYear, month: currentMonth, day: currentDay } = getAppDateParts();
	const currentDate = new Date(currentYear, currentMonth - 1, currentDay);
	const ranges = [];

	for (let i = count - 1; i >= 0; i--) {
		const targetDate = new Date(currentYear, currentMonth - 1 - i, 1);

		if (targetDate > currentDate) continue;

		const targetMonth = targetDate.getMonth() + 1;
		const targetYear = targetDate.getFullYear();
		const { startDate, endDate } = getMonthDateRange(targetMonth, targetYear);

		ranges.push({ month: targetMonth, year: targetYear, startDate, endDate });
	}

	return ranges;
}

/**
 * Date ranges for each month of `year`, stopping at the current month: all 12 for a past year,
 * none for a future one.
 */
export function getCalendarYearMonthsRange(year: number) {
	const { year: currentYear, month: currentMonth, day: currentDay } = getAppDateParts();
	const currentDate = new Date(currentYear, currentMonth - 1, currentDay);
	const ranges = [];

	for (let month = 1; month <= 12; month++) {
		const monthDate = new Date(year, month - 1, 1);

		if (monthDate > currentDate) break;

		const { startDate, endDate } = getMonthDateRange(month, year);
		ranges.push({ month, year, startDate, endDate });
	}

	return ranges;
}

function buildPeriodProgress(
	kind: PeriodProgressKind,
	elapsedUnits: number,
	totalUnits: number,
	status: PeriodProgressStatus,
	unit: PeriodProgressUnit
): PeriodProgress {
	const safeTotalUnits = Math.max(totalUnits, 1);
	const percentage = Math.min(100, Math.max(0, (elapsedUnits / safeTotalUnits) * 100));

	return {
		kind,
		elapsedUnits,
		totalUnits,
		percentage,
		status,
		unit
	};
}

/**
 * How far through `month` the reference date is, in the app time zone (so it agrees with
 * `getMonthYearFromUrl`). The current month counts days elapsed.
 */
export function getMonthProgress(
	month: number,
	year: number,
	referenceDate: Date = new Date()
): PeriodProgress {
	const totalUnits = new Date(year, month, 0).getDate();
	const {
		year: referenceYear,
		month: referenceMonth,
		day: referenceDay
	} = getAppDateParts(referenceDate);

	if (year < referenceYear || (year === referenceYear && month < referenceMonth)) {
		return buildPeriodProgress('month', totalUnits, totalUnits, 'past', 'day');
	}

	if (year > referenceYear || (year === referenceYear && month > referenceMonth)) {
		return buildPeriodProgress('month', 0, totalUnits, 'future', 'day');
	}

	return buildPeriodProgress('month', referenceDay, totalUnits, 'current', 'day');
}

/**
 * Count the months of `year` that have fully elapsed, as observed in the app
 * time zone so it agrees with the month/year resolved by getMonthYearFromUrl.
 * Past years count 12, future years 0, and the current year counts the months
 * before the current one (January → 0).
 */
export function calculateMonthsSinceJanuary(
	year: number,
	referenceDate: Date = new Date()
): number {
	const current = getCurrentAppMonthYear(referenceDate);

	if (year < current.year) {
		return 12;
	}

	if (year > current.year) {
		return 0;
	}

	return current.month - 1;
}

/**
 * How far through `year` the reference date is, in the app time zone (so it agrees with
 * `getMonthYearFromUrl`). The current year counts the months before the current one.
 */
export function getYearProgress(year: number, referenceDate: Date = new Date()): PeriodProgress {
	const totalUnits = 12;
	const { year: referenceYear, month: referenceMonth } = getAppDateParts(referenceDate);

	if (year < referenceYear) {
		return buildPeriodProgress('year', totalUnits, totalUnits, 'past', 'month');
	}

	if (year > referenceYear) {
		return buildPeriodProgress('year', 0, totalUnits, 'future', 'month');
	}

	return buildPeriodProgress('year', referenceMonth - 1, totalUnits, 'current', 'month');
}
