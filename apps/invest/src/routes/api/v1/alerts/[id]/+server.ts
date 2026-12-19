import { writeAlert } from '#lib/server/alerts.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';
import { maxTrackedSecurities } from '#lib/server/app-settings.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = writeRoute({
	scope: 'alerts:write',
	failure: 'Failed to delete the alert',
	write: ({ userId, id }) => {
		accepted(
			writeAlert(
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
