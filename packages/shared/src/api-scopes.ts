import { z } from 'zod';

const permissionsSchema = z.record(z.string(), z.array(z.string()));

export function scopesToPermissions(scopes: readonly string[]): Record<string, string[]> {
	const permissions: Record<string, string[]> = {};
	for (const scope of scopes) {
		const [resource, action] = scope.split(':');
		(permissions[resource] ??= []).push(action);
	}
	return permissions;
}

export function permissionsForScope(scope: string): Record<string, string[]> {
	const [resource, action] = scope.split(':');
	return { [resource]: [action] };
}

export function parsePermissions(raw: string | null): Record<string, string[]> | null {
	if (!raw) return null;
	try {
		const parsed = permissionsSchema.safeParse(JSON.parse(raw));
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}
