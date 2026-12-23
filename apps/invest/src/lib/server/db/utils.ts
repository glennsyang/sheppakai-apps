import { randomUUID } from 'node:crypto';

import { withTimestampsForUpdate } from '@sheppakai/shared/timestamps';

export const generateId = () => randomUUID();

export function withUpdatedAt<T extends Record<string, unknown>>(
	data: T,
	now: Date = new Date()
): T & { updatedAt: Date } {
	return { ...data, ...withTimestampsForUpdate(now) };
}
