import { writeAlert } from '#lib/server/alerts.js';
import { alertRecord } from '#lib/server/api/records.js';
import { writeRoute } from '#lib/server/api/write-route.js';
import { maxTrackedSecurities } from '#lib/server/app-settings.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const POST: RequestHandler = writeRoute({
	scope: 'alerts:write',
	failure: 'Failed to re-arm the alert',
	write: ({ userId, id }) =>
		writeAlert(
			userId,
			{ kind: 'rearm', id },
			{
				maxTracked: maxTrackedSecurities(),
				today: todayInAppTimeZone()
			}
		),
	record: (userId, { id, met }) => ({ ...alertRecord(userId, id), alreadyMet: met })
});
