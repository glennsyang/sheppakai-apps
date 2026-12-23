/** Pass one `now` to every helper call in a multi-row write so all rows get the same timestamp. */

export function withTimestampsForCreate(now: Date = new Date()): {
	createdAt: Date;
	updatedAt: Date;
} {
	return { createdAt: now, updatedAt: now };
}

export function withTimestampsForUpdate(now: Date = new Date()): { updatedAt: Date } {
	return { updatedAt: now };
}
