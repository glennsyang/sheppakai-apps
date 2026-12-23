import { redirect } from '@sveltejs/kit';

import { SIGN_IN_ROUTE } from '#lib/auth-routes.js';
import { isAdminUser } from '#lib/server/actions/auth-guard.js';
import { categoryQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';

import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(302, SIGN_IN_ROUTE);
	}

	// Not from `role`: an ADMIN_USER_IDS admin must see the admin nav too.
	const isAdmin = isAdminUser(locals.user);

	try {
		const categories = await categoryQueries.findAll();

		return { categories, isAdmin };
	} catch (error) {
		logger.error('Failed to load categories:', error);
		return {
			categories: [],
			isAdmin,
			categoriesLoadError: 'Failed to load categories. Please try refreshing the page.'
		};
	}
};
