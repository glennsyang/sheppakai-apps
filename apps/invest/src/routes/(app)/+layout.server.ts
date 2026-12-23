import { redirect } from '@sveltejs/kit';

import { SIGN_IN_ROUTE } from '#lib/auth-routes.js';
import { isAdminUser } from '#lib/server/actions/auth-guard.js';
import { publication } from '#lib/server/publication.js';

import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(302, SIGN_IN_ROUTE);
	}

	// Not from `role`: an ADMIN_USER_IDS admin must see the admin nav too.
	return { isAdmin: isAdminUser(locals.user), publication: publication() };
};
