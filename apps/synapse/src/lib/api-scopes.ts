export const API_SCOPES = [
	'tasks:read',
	'tasks:write',
	'mood:read',
	'mood:write',
	'workouts:read',
	'workouts:write',
	'meals:read',
	'meals:write',
	'visits:read',
	'visits:write',
	'people:read',
	'journal:read',
	'journal:write',
	'meditation:read',
	'agenda:read',
	'family-worship:read',
	'family-worship:write',
	'weigh-ins:read',
	'weigh-ins:write'
] as const;

export type ApiScope = (typeof API_SCOPES)[number];

export { scopesToPermissions } from '@sheppakai/shared/api-scopes';
