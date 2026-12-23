export const API_SCOPES = [
	'pantry:read',
	'pantry:write',
	'recipes:read',
	'recipes:write',
	'plans:read',
	'plans:write',
	'suggest:write'
] as const;

export type ApiScope = (typeof API_SCOPES)[number];

export { scopesToPermissions } from '@sheppakai/shared/api-scopes';
