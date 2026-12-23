import { error, isHttpError, isRedirect } from '@sveltejs/kit';

import { getUser } from '#lib/server/actions/auth-guard.js';
import { splitEditActions, splitReviewActions } from '#lib/server/actions/split-actions.js';
import { aiAnalysisHistory } from '#lib/server/ai-analysis/index.js';
import { loadCouldBuy } from '#lib/server/could-buy.js';
import { logger } from '#lib/server/logger.js';
import { securityPageForUser } from '#lib/server/security-page.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const user = getUser(locals);
	try {
		const today = todayInAppTimeZone();
		const page = await securityPageForUser(user.id, params.id, today);
		if (!page) error(404, 'Security not found');
		const { couldBuy, sharesFor } = loadCouldBuy(user.id, url);
		return {
			...page,
			today,
			aiAnalyses: aiAnalysisHistory(user.id, params.id),
			couldBuy: {
				...couldBuy,
				shares: sharesFor(page.latestClose?.close ?? null, page.security.currency)
			}
		};
	} catch (err) {
		if (isHttpError(err) || isRedirect(err)) throw err;
		logger.error('Failed to load security page:', err, { userId: user.id, securityId: params.id });
		error(500, 'Failed to load this security. Please try refreshing the page.');
	}
};

export const actions: Actions = {
	...splitEditActions,
	...splitReviewActions
};
