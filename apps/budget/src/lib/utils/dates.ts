// Entry dates are app-time-zone timestamps; created_at / updated_at are UTC (SQLite's
// current_timestamp).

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

export function formatDateForStorage(dateString: string): string {
	const time = new Intl.DateTimeFormat('en-US', {
		timeZone: APP_TIME_ZONE,
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23'
	}).format(new Date());
	return `${dateString} ${time}`;
}

export function extractDateFromTimestamp(timestamp: string): string {
	return timestamp.split(' ')[0];
}

export function formatLocalTimestamp(timestamp: string, format: string = 'MMM DD, YYYY'): string {
	// A date-only string parses as UTC midnight, a day early west of UTC; T00:00:00 forces local
	// parsing.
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

export function formatDayHeading(timestamp: string, now: Date = new Date()): string {
	const normalized =
		timestamp.length === 10 ? `${timestamp}T00:00:00` : timestamp.replace(' ', 'T');
	const date = new Date(normalized);
	return date.toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		...(date.getFullYear() === getAppDateParts(now).year ? {} : { year: 'numeric' })
	});
}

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

/** Compares the YYYY-MM-DD part only, to match the queries' `date(col)` bounds. */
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

export function padMonth(month: number | string): string {
	return month.toString().padStart(2, '0');
}

export function toMonthKey(month: number, year: number): string {
	return `${year}-${padMonth(month)}`;
}

export function monthKeyToUtcDate(monthKey: string): Date {
	const [year, month] = monthKey.split('-').map(Number);
	return new Date(Date.UTC(year, month - 1, 1));
}

export function utcDateToMonthKey(date: Date): string {
	return toMonthKey(date.getUTCMonth() + 1, date.getUTCFullYear());
}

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

export function getCurrentAppMonthYear(date: Date = new Date()): {
	month: number;
	year: number;
} {
	const { month, year } = getAppDateParts(date);
	return { month, year };
}

export function currentMonthKey(now: Date = new Date()): string {
	return getAppTodayDate(now).slice(0, 7);
}

export function getAppTodayDate(date: Date = new Date()): string {
	const { year, month, day } = getAppDateParts(date);
	return `${year}-${padMonth(month)}-${padMonth(day)}`;
}

export function parseMonthParam(value: string | null, fallback: number): number {
	if (value === null || !/^\d{1,2}$/.test(value)) return fallback;
	const month = Number(value);
	return month >= 1 && month <= 12 ? month : fallback;
}

export function parseYearParam(value: string | null, fallback: number): number {
	if (value === null || !/^\d{4}$/.test(value)) return fallback;
	const year = Number(value);
	return year >= 1900 ? year : fallback;
}

const FIRST_DATA_YEAR = 2025;

/**
 * Adds `selectedYear` even when out of range (a hand-typed `?year=`), so the picker always contains
 * the year shown.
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

export function getMonthYearFromUrl(url: URL): { month: number; year: number } {
	const current = getCurrentAppMonthYear();

	return {
		month: parseMonthParam(url.searchParams.get('month'), current.month),
		year: parseYearParam(url.searchParams.get('year'), current.year)
	};
}

export function getMonthRangeFromUrl(url: URL) {
	const { month, year } = getMonthYearFromUrl(url);
	const { startDate, endDate } = getMonthDateRange(month, year);

	return { month, year, startDate, endDate };
}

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
