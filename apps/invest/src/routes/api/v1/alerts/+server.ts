import { alertsForUser, writeAlert } from '#lib/server/alerts.js';
import { readRoute } from '#lib/server/api/read-route.js';
import { alertRecord } from '#lib/server/api/records.js';
import { apiCreateAlert } from '#lib/server/api/schemas/writes.js';
import { accepted, writeRoute } from '#lib/server/api/write-route.js';
import { maxTrackedSecurities } from '#lib/server/app-settings.js';
import { todayInAppTimeZone } from '#lib/utils/dates.js';

import type { RequestHandler } from './$types';

export const GET: RequestHandler = readRoute({
	scope: 'alerts:read',
	failure: 'Failed to load alerts',
	read: ({ userId }) => alertsForUser(userId, todayInAppTimeZone())
});

export const POST: RequestHandler = writeRoute({
	scope: 'alerts:write',
	body: apiCreateAlert,
	status: 201,
	failure: 'Failed to create the alert',
	write: ({ userId, body }) => {
		const { id, met } = accepted(
			writeAlert(
				userId,
				{ kind: 'create', values: body },
				{
					maxTracked: maxTrackedSecurities(),
					today: todayInAppTimeZone()
				}
			)
		);
		return { ...alertRecord(userId, id), alreadyMet: met };
	}
});
