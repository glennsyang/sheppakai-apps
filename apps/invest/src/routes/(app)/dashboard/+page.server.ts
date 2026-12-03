import { getUser } from '#lib/server/actions/auth-guard.js';
import { holdingsForUser } from '#lib/server/holdings/index.js';
import { logger } from '#lib/server/logger.js';

import type { PageServerLoad } from './$types';

// A basic Holdings table until the dashboard valuation ticket adds prices and returns.

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);
	try {
		return { holdings: await holdingsForUser(user.id) };
	} catch (error) {
		logger.error('Failed to load holdings:', error, { userId: user.id });
		return {
			holdings: [],
			loadError: 'Failed to load your holdings. Please try refreshing the page.'
		};
	}
};
