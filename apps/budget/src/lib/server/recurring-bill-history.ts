import type { UpcomingBill } from '#lib/types.js';
import { padMonth, toMonthKey } from '#lib/utils/dates.js';

/**
 * Months are `YYYY-MM` keys, which compare correctly as strings. Payment periods are `YYYY-MM`
 * (Monthly) or `YYYY` (Yearly).
 */

type Cadence = 'Monthly' | 'Yearly';

type BillPriceRange = { effectiveFrom: string; effectiveTo: string | null };
type BillPriceAmount = { amount: number; cadence: Cadence };

export function previousMonthKey(monthKey: string): string {
	const [year, month] = monthKey.split('-').map(Number);
	return month === 1 ? toMonthKey(12, year - 1) : toMonthKey(month - 1, year);
}

export function nextMonthKey(monthKey: string): string {
	const [year, month] = monthKey.split('-').map(Number);
	return month === 12 ? toMonthKey(1, year + 1) : toMonthKey(month + 1, year);
}

export function periodKey(cadence: Cadence, monthKey: string): string {
	return cadence === 'Yearly' ? monthKey.slice(0, 4) : monthKey;
}

export function isActiveIn(price: BillPriceRange, monthKey: string): boolean {
	return (
		price.effectiveFrom <= monthKey && (price.effectiveTo === null || price.effectiveTo >= monthKey)
	);
}

function monthlyShare(price: BillPriceAmount): number {
	return price.cadence === 'Yearly' ? price.amount / 12 : price.amount;
}

export function recurringBillsTotalForMonth(
	prices: Array<BillPriceRange & BillPriceAmount>,
	monthKey: string
): number {
	return prices.reduce(
		(acc, price) => (isActiveIn(price, monthKey) ? acc + monthlyShare(price) : acc),
		0
	);
}

type PaymentPeriods = { payments: Array<{ period: string }> };

export function withPaid<R extends PaymentPeriods>(
	row: R,
	cadence: Cadence,
	monthKey: string
): Omit<R, 'payments'> & { paid: boolean } {
	const { payments, ...rest } = row;
	const period = periodKey(cadence, monthKey);
	return { ...rest, paid: payments.some((p) => p.period === period) };
}

export function recurringBillsForMonth<R extends PaymentPeriods & { merchant: string }>(
	history: Array<BillPriceRange & BillPriceAmount & { recurringBill: R }>,
	monthKey: string
): Array<Omit<R, 'payments'> & BillPriceAmount & { paid: boolean }> {
	return history
		.filter((price) => isActiveIn(price, monthKey))
		.map((price) => ({
			...withPaid(price.recurringBill, price.cadence, monthKey),
			amount: price.amount,
			cadence: price.cadence
		}))
		.toSorted((a, b) => a.merchant.localeCompare(b.merchant));
}

const UPCOMING_WINDOW_DAYS = 14;

type DueBill = {
	paid: boolean;
	dueDay: number | null;
	dueMonth: number | null;
	cadence: Cadence;
};

function dayNumber(isoDate: string): number {
	const [year, month, day] = isoDate.split('-').map(Number);
	return Date.UTC(year, month - 1, day) / 86_400_000;
}

/** `dueDay` is clamped to the month's last day (31 in February → 28/29). */
function dueDateIn(dueDay: number, dueMonth: number | null, cadence: Cadence, monthKey: string) {
	const [year, viewedMonth] = monthKey.split('-').map(Number);
	const month = cadence === 'Yearly' && dueMonth ? dueMonth : viewedMonth;
	const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
	return `${toMonthKey(month, year)}-${padMonth(Math.min(dueDay, lastDay))}`;
}

/** Includes Overdue Bills. `today` is `YYYY-MM-DD` in the app time zone. */
export function upcomingBills<B extends DueBill>(
	bills: B[],
	monthKey: string,
	today: string
): UpcomingBill<B>[] {
	const todayNumber = dayNumber(today);
	return bills
		.flatMap((bill) => {
			if (bill.paid || bill.dueDay == null) return [];
			const dueDate = dueDateIn(bill.dueDay, bill.dueMonth, bill.cadence, monthKey);
			const daysUntilDue = dayNumber(dueDate) - todayNumber;
			return [{ bill, dueDate, daysUntilDue, overdue: daysUntilDue < 0 }];
		})
		.filter(({ daysUntilDue }) => daysUntilDue <= UPCOMING_WINDOW_DAYS)
		.toSorted((a, b) => a.daysUntilDue - b.daysUntilDue);
}
