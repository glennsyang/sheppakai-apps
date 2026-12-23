import { randomUUID } from 'node:crypto';

import { withTimestampsForUpdate } from '@sheppakai/shared/timestamps';
import { type SQL, sql } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

export const generateId = () => randomUUID();

export function withUpdatedAt<T extends Record<string, unknown>>(
	data: T,
	now: Date = new Date()
): T & { updatedAt: Date } {
	return { ...data, ...withTimestampsForUpdate(now) };
}

/**
 * Stored values mix `YYYY-MM-DD` and `YYYY-MM-DD HH:MM:SS`, so the upper bound is the start of the
 * next day.
 */
export function dateInRange(column: SQLiteColumn, startDate: string, endDate: string): SQL[] {
	return [sql`${column} >= date(${startDate})`, sql`${column} < date(${endDate}, '+1 day')`];
}
