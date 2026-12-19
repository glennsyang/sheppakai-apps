import { watchRecord } from '#lib/server/api/records.js';
import { apiUpdateWatch } from '#lib/server/api/schemas/writes.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';
import { maxTrackedSecurities } from '#lib/server/app-settings.js';
import { writeWatch } from '#lib/server/watchlist.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = writeRoute({
	scope: 'watchlist:write',
	body: apiUpdateWatch,
	failure: 'Failed to update the watchlist entry',
	write: ({ userId, id, body }) => {
		const { met } = accepted(
			writeWatch(
				userId,
				{ kind: 'update', id, values: body },
				{
					maxTracked: maxTrackedSecurities(),
					today: todayInAppTimeZone()
				}
			)
		);
		return { ...watchRecord(userId, id), alreadyMet: met };
	}
});

export const DELETE: RequestHandler = writeRoute({
	scope: 'watchlist:write',
	failure: 'Failed to remove the watchlist entry',
	write: ({ userId, id }) => {
		accepted(
			writeWatch(
				userId,
				{ kind: 'delete', id },
				{
					maxTracked: maxTrackedSecurities(),
					today: todayInAppTimeZone()
				}
			)
		);
		return { id };
	}
});
