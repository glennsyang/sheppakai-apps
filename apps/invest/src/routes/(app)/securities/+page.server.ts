import { getUser } from '#lib/server/actions/auth-guard.js';
import { loadSecurityPicker, securityPickerActions } from '#lib/server/actions/security-picker.js';
import { securityQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';

import type { Actions, PageServerLoad } from './$types';

// A simple Securities list showing the shared picker, until Transactions exist (#468).

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const picker = await loadSecurityPicker();

	try {
		return { ...picker, securities: await securityQueries.list() };
	} catch (error) {
		logger.error('Failed to load securities:', error, { userId: user.id });
		return {
			...picker,
			securities: [],
			loadError: 'Failed to load your securities. Please try refreshing the page.'
		};
	}
};

export const actions: Actions = { ...securityPickerActions };
