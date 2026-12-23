// A Next Visit lives on the member (`people.scheduledVisitDate`): logging a visit always replaces
// it, so one logged without a Next Visit clears it. better-sqlite3 transaction callbacks are
// synchronous: use `.get()` / `.run()` inside them.
import { and, eq } from 'drizzle-orm';

import type { getDb } from '#lib/server/db/index.js';
import { people, visits } from '#lib/server/db/schema/index.js';
import {
	generateId,
	withTimestampsForCreate,
	withTimestampsForUpdate
} from '#lib/server/db/utils.js';

type Db = ReturnType<typeof getDb>;

type Visit = typeof visits.$inferSelect;

export type VisitFields = {
	date: string;
	time: string | null;
	companions: string[] | null;
	notes: string | null;
	nextVisitDate: string | null;
};

/** `undefined` keeps the stored value; `null` clears a nullable one. */
type VisitPatch = Partial<VisitFields>;

function companionsToJson(companions: string[] | null | undefined): string | null | undefined {
	if (companions === undefined) return undefined;
	return companions && companions.length > 0 ? JSON.stringify(companions) : null;
}

export function logVisit(
	db: Db,
	userId: string,
	personId: string,
	{ nextVisitDate, companions, ...fields }: VisitFields,
	now = new Date()
): Visit | null {
	const ownedPerson = and(eq(people.id, personId), eq(people.userId, userId));

	return db.transaction((tx) => {
		const person = tx.select({ id: people.id }).from(people).where(ownedPerson).get();
		if (!person) return null;

		const visit = tx
			.insert(visits)
			.values({
				id: generateId(),
				personId,
				userId,
				...fields,
				companions: companionsToJson(companions),
				...withTimestampsForCreate(now)
			})
			.returning()
			.get();

		tx.update(people)
			.set({ scheduledVisitDate: nextVisitDate, ...withTimestampsForUpdate(now) })
			.where(ownedPerson)
			.run();

		return visit;
	});
}

/** Pass `personId` to also require the visit to belong to that member. */
export function updateVisit(
	db: Db,
	userId: string,
	visitId: string,
	{ nextVisitDate, companions, ...patch }: VisitPatch,
	{ personId, now = new Date() }: { personId?: string; now?: Date } = {}
): Visit | null {
	const conditions = [eq(visits.id, visitId), eq(visits.userId, userId)];
	if (personId) conditions.push(eq(visits.personId, personId));

	return db.transaction((tx) => {
		// Drizzle leaves out `undefined` values in `.set()`, so a patch only touches the fields it
		// names.
		const visit = tx
			.update(visits)
			.set({ ...patch, companions: companionsToJson(companions), ...withTimestampsForUpdate(now) })
			.where(and(...conditions))
			.returning()
			.get();

		if (!visit) return null;

		if (nextVisitDate !== undefined) {
			tx.update(people)
				.set({ scheduledVisitDate: nextVisitDate, ...withTimestampsForUpdate(now) })
				.where(and(eq(people.id, visit.personId), eq(people.userId, userId)))
				.run();
		}

		return visit;
	});
}
