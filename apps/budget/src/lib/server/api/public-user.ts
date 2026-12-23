// API key holders must not see owners' email, role or ban details.

const PUBLIC_USER_FIELDS = ['id', 'name'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return (
		typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
	);
}

function toPublicUser(user: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(
		PUBLIC_USER_FIELDS.filter((field) => field in user).map((field) => [field, user[field]])
	);
}

export function withPublicUsers(data: unknown): unknown {
	if (Array.isArray(data)) return data.map(withPublicUsers);
	if (!isPlainObject(data)) return data;
	return Object.fromEntries(
		Object.entries(data).map(([key, value]) => [
			key,
			key === 'user' && isPlainObject(value) ? toPublicUser(value) : withPublicUsers(value)
		])
	);
}
