import { redirect } from '@sveltejs/kit';

import { assertAdmin } from '#lib/server/actions/auth-guard.js';

import type { PageServerLoad } from './$types';

// Keeps bookmarked `/admin?tab=…` links working.
const PAGE_FOR_TAB = new Map([
	['archived-persons', '/admin/archived-members'],
	['api-keys', '/admin/api-keys'],
	['api-logs', '/admin/api-logs']
]);

export const load: PageServerLoad = async ({ locals, url }) => {
	assertAdmin(locals);

	throw redirect(302, PAGE_FOR_TAB.get(url.searchParams.get('tab') ?? '') ?? '/admin/users');
};
