/**
 * Add a scope only together with the routes that check it: existing keys would silently gain access
 * when the routes ship.
 */
export const API_SCOPES = [
	'accounts:read',
	'accounts:write',
	'transactions:read',
	'transactions:write',
	'securities:read',
	'securities:write',
	'securities:search',
	'portfolio:read',
	'watchlist:read',
	'watchlist:write',
	'alerts:read',
	'alerts:write'
] as const;

export type ApiScope = (typeof API_SCOPES)[number];

export { scopesToPermissions } from '@sheppakai/shared/api-scopes';
