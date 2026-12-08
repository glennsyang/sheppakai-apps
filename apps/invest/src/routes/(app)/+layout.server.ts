import { redirect } from '@sveltejs/kit';

import { SIGN_IN_ROUTE } from '#lib/auth-routes.js';
import { isAdminUser } from '#lib/server/actions/auth-guard.js';
import { publication } from '#lib/server/publication.js';

import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	// Redirect to sign-in if not authenticated. Auth pages live in the sibling
	// `(auth)` route group, so they never reach this guard.
	if (!locals.user) {
		throw redirect(302, SIGN_IN_ROUTE);
	}

	// Computed here, not from `role`, so an admin listed in ADMIN_USER_IDS sees the admin nav.
	// `user` comes from the root layout; this guard only narrows who reaches the group.
	// The band's publication stamp is on every page, so it loads here.
	return { isAdmin: isAdminUser(locals.user), publication: publication() };
};
