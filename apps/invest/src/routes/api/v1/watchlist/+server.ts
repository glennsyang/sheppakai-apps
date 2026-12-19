import { readRoute } from '#lib/server/api/read-route.js';
import { watchRecord } from '#lib/server/api/records.js';
import { apiCreateWatch } from '#lib/server/api/schemas/writes.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';
import { maxTrackedSecurities } from '#lib/server/app-settings.js';
import { watchlistForUser, writeWatch } from '#lib/server/watchlist.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'watchlist:read',
	failure: 'Failed to load the watchlist',
	read: ({ userId }) => watchlistForUser(userId, todayInAppTimeZone())
});

export const POST: RequestHandler = writeRoute({
	scope: 'watchlist:write',
	body: apiCreateWatch,
	status: 201,
	failure: 'Failed to add to the watchlist',
	write: ({ userId, body }) => {
		const { id, met } = accepted(
			writeWatch(
				userId,
				{ kind: 'create', values: body },
				{
					maxTracked: maxTrackedSecurities(),
					today: todayInAppTimeZone()
				}
			)
		);
		return { ...watchRecord(userId, id), alreadyMet: met };
	}
});
