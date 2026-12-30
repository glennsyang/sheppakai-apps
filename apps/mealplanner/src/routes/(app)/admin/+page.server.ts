import { redirect } from '@sveltejs/kit';

import { assertAdmin } from '#lib/server/actions/auth-guard.js';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	assertAdmin(locals);

	throw redirect(302, '/admin/users');
};
