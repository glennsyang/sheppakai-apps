/**
 * This app's full set of permissions an external API key can be granted. Kept as a flat
 * `resource:action` string so it's easy to render as UI checkboxes and store on a
 * superforms schema, while still mapping cleanly onto the `{ resource: string[] }`
 * permissions record the better-auth API key plugin expects.
 *
 * Add a scope only together with the routes that check it: a key can hold a scope before it does
 * anything, and would silently gain that access when the routes ship.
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
