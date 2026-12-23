import { assertAdmin } from '#lib/server/actions/auth-guard.js';

import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	assertAdmin(locals);
};
