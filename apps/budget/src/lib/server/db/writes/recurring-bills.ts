import { and, asc, eq, gte, isNull, lte, or } from 'drizzle-orm';

import { getDb } from '#lib/server/db/index.js';
import { recurringBillQueries } from '#lib/server/db/queries/index.js';
import { billPayment, billPrice, recurringBill } from '#lib/server/db/schema/index.js';
import { withUpdatedAt } from '#lib/server/db/utils.js';
import { nextMonthKey, periodKey, previousMonthKey } from '#lib/server/recurring-bill-history.js';
import type { RecurringBill } from '#lib/types.js';
import { currentMonthKey } from '#lib/utils/dates.js';

/**
 * The single write path for recurring bills. Changes apply from the current month on, so past
 * totals never move; `setRecurringBillAmountForMonth` is the one exception.
 */

type RecurringBillInput = {
	merchant: string;
	description: string;
	cadence: RecurringBill['cadence'];
	amount: number;
	dueDay?: number | null;
	dueMonth?: number | null;
};

function toRecurringBillRow(input: RecurringBillInput) {
	return {
		merchant: input.merchant,
		description: input.description,
		cadence: input.cadence,
		amount: input.amount,
		dueDay: input.dueDay ?? null,
		dueMonth: input.dueMonth ?? null
	};
}

export function createRecurringBill(
	input: RecurringBillInput,
	userId: string,
	now = new Date()
): string {
	const monthKey = currentMonthKey(now);

	return getDb().transaction((tx) => {
		const [inserted] = tx
			.insert(recurringBill)
			.values({ ...toRecurringBillRow(input), userId })
			.returning({ id: recurringBill.id })
			.all();
		tx.insert(billPrice)
			.values({
				recurringBillId: inserted.id,
				amount: input.amount,
				cadence: input.cadence,
				effectiveFrom: monthKey
			})
			.run();
		return inserted.id;
	});
}

/**
 * A new amount or cadence opens a new price this month; one already opened this month is edited in
 * place.
 */
export function updateRecurringBill(
	id: string,
	input: RecurringBillInput,
	now = new Date()
): boolean {
	const monthKey = currentMonthKey(now);

	return getDb().transaction((tx) => {
		const updated = tx
			.update(recurringBill)
			.set(withUpdatedAt(toRecurringBillRow(input), now))
			.where(and(eq(recurringBill.id, id), isNull(recurringBill.endedAt)))
			.returning({ id: recurringBill.id })
			.all();
		if (updated.length === 0) return false;

		const open = tx
			.select()
			.from(billPrice)
			.where(and(eq(billPrice.recurringBillId, id), isNull(billPrice.effectiveTo)))
			.get();
		const values = { amount: input.amount, cadence: input.cadence };

		if (open && open.amount === input.amount && open.cadence === input.cadence) return true;

		if (open && open.effectiveFrom >= monthKey) {
			tx.update(billPrice).set(values).where(eq(billPrice.id, open.id)).run();
			return true;
		}

		if (open) {
			tx.update(billPrice)
				.set({ effectiveTo: previousMonthKey(monthKey) })
				.where(eq(billPrice.id, open.id))
				.run();
		}
		tx.insert(billPrice)
			.values({ recurringBillId: id, ...values, effectiveFrom: monthKey })
			.run();
		return true;
	});
}

type PastAmountResult = 'updated' | 'not-found' | 'not-past';

/**
 * Splits the price in effect that month into up to three, so the other months keep the old amount.
 */
export function setRecurringBillAmountForMonth(
	id: string,
	monthKey: string,
	amount: number,
	now = new Date()
): PastAmountResult {
	if (monthKey >= currentMonthKey(now)) return 'not-past';

	return getDb().transaction((tx) => {
		const price = tx
			.select()
			.from(billPrice)
			.where(
				and(
					eq(billPrice.recurringBillId, id),
					lte(billPrice.effectiveFrom, monthKey),
					or(isNull(billPrice.effectiveTo), gte(billPrice.effectiveTo, monthKey))
				)
			)
			.get();
		if (!price) return 'not-found';
		if (price.amount === amount) return 'updated';

		const { effectiveFrom, effectiveTo, cadence } = price;
		const pieces = [
			effectiveFrom < monthKey && {
				amount: price.amount,
				effectiveFrom,
				effectiveTo: previousMonthKey(monthKey)
			},
			{ amount, effectiveFrom: monthKey, effectiveTo: monthKey },
			(effectiveTo === null || effectiveTo > monthKey) && {
				amount: price.amount,
				effectiveFrom: nextMonthKey(monthKey),
				effectiveTo
			}
		].filter((piece) => piece !== false);

		tx.delete(billPrice).where(eq(billPrice.id, price.id)).run();
		tx.insert(billPrice)
			.values(pieces.map((piece) => ({ ...piece, recurringBillId: id, cadence })))
			.run();
		return 'updated';
	});
}

/**
 * Soft-deleted so past months keep counting it; a bill that started this month has no past and is
 * removed.
 */
export function deleteRecurringBill(id: string, now = new Date()): void {
	const monthKey = currentMonthKey(now);

	getDb().transaction((tx) => {
		const first = tx
			.select({ effectiveFrom: billPrice.effectiveFrom })
			.from(billPrice)
			.where(eq(billPrice.recurringBillId, id))
			.orderBy(asc(billPrice.effectiveFrom))
			.get();

		if (!first || first.effectiveFrom >= monthKey) {
			tx.delete(recurringBill).where(eq(recurringBill.id, id)).run();
			return;
		}

		tx.update(billPrice)
			.set({ effectiveTo: previousMonthKey(monthKey) })
			.where(and(eq(billPrice.recurringBillId, id), isNull(billPrice.effectiveTo)))
			.run();
		tx.update(recurringBill)
			.set(withUpdatedAt({ endedAt: now }, now))
			.where(eq(recurringBill.id, id))
			.run();
	});
}

/**
 * The API gates this behind the narrow `recurring:markPaid` scope, so it must not update other
 * fields.
 */
export async function markRecurringBillPaid(
	id: string,
	paid: boolean,
	now = new Date()
): Promise<RecurringBill | undefined> {
	const existing = await recurringBillQueries.findActiveById(id, now);
	if (!existing) return undefined;

	const period = periodKey(existing.cadence, currentMonthKey(now));

	if (paid) {
		await getDb()
			.insert(billPayment)
			.values({ recurringBillId: id, period, paidAt: now })
			.onConflictDoNothing();
	} else {
		await getDb()
			.delete(billPayment)
			.where(and(eq(billPayment.recurringBillId, id), eq(billPayment.period, period)));
	}

	return recurringBillQueries.findActiveById(id, now);
}
