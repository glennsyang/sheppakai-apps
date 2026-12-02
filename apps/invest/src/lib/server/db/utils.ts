import { randomUUID } from 'node:crypto';

import { withTimestampsForUpdate } from '@sheppakai/shared/timestamps';

/** Id for new rows. */
export const generateId = () => randomUUID();

/** Stamp `updatedAt` on an update (inserts get both timestamps from column defaults). */
export function withUpdatedAt<T extends Record<string, unknown>>(
	data: T,
	now: Date = new Date()
): T & { updatedAt: Date } {
	return { ...data, ...withTimestampsForUpdate(now) };
}
