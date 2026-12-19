import { readRoute } from '#lib/server/api/read-route.js';
import { apiCouldBuyQuery } from '#lib/server/api/schemas/queries.js';
import { getDb } from '#lib/server/db/index.js';
import { investmentAccountQueries, securityQueries } from '#lib/server/db/queries/index.js';
import { couldBuyForUser } from '#lib/server/holdings/index.js';
import { closesForSecurity, latestCloseOf } from '#lib/server/security-page.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'portfolio:read',
	query: apiCouldBuyQuery,
	failure: 'Failed to work out what could be bought',
	notFound: 'Account or security not found.',
	read: ({ userId, query: { accountId, securityId } }) => {
		const db = getDb();
		const account = investmentAccountQueries.findCashAccountForUser(db, userId, accountId);
		const security = securityQueries.findById(db, securityId);
		if (!account || !security) return undefined;

		const latestClose = latestCloseOf(closesForSecurity(securityId, todayInAppTimeZone()));
		const { couldBuy, sharesFor } = couldBuyForUser(userId, accountId);
		// An Account with no cash start isn't a choice, so another one may have been chosen for it.
		const chosen = couldBuy.chosen?.id === accountId ? couldBuy.chosen : null;
		return {
			accountId,
			securityId,
			baseCurrency: account.baseCurrency,
			cash: chosen?.cash ?? null,
			currency: security.currency,
			latestClose: latestClose && { date: latestClose.date, close: latestClose.close },
			shares: chosen ? sharesFor(latestClose?.close ?? null, security.currency) : null
		};
	}
});
