import { getUser } from '#lib/server/actions/auth-guard.js';
import { loadSecurityPicker, securityPickerActions } from '#lib/server/actions/security-picker.js';
import { splitEditActions } from '#lib/server/actions/split-actions.js';
import { securityQueries, splitQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';

import type { Actions, PageServerLoad } from './$types';

// Every Security picked so far, with the shared picker to add more, and their Splits: the user
// adds one the provider missed, and corrects or deletes a wrong one.

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	const picker = await loadSecurityPicker();

	try {
		return {
			...picker,
			securities: await securityQueries.list(),
			splits: splitQueries.forSecurities()
		};
	} catch (error) {
		logger.error('Failed to load securities:', error, { userId: user.id });
		return {
			...picker,
			securities: [],
			splits: [],
			loadError: 'Failed to load your securities. Please try refreshing the page.'
		};
	}
};

export const actions: Actions = {
	...securityPickerActions,
	...splitEditActions
};
