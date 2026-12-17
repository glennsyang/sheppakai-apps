import { parseJsonBody } from '@sheppakai/shared/api-write';

import type { ScheduledDay } from '#lib/schemas/family-worship.js';
import { familyWorshipApiError } from '#lib/server/api/family-worship.js';
import { handleApiWrite } from '#lib/server/api/handle-write.js';
import { requireApiKey } from '#lib/server/api/require-api-key.js';
import { apiError } from '#lib/server/api/response.js';
import { apiRescheduleWeekSchema } from '#lib/server/api/schemas/family-worship.js';
import { getDb } from '#lib/server/db/index.js';
import {
	clearReschedule,
	getThisWeek,
	rescheduleWeek
} from '#lib/server/family-worship/family-worship.js';

import type { RequestHandler } from './$types';

/** The week's Scheduled Day after the write, as the plan reports it. */
function scheduledDay(
	db: ReturnType<typeof getDb>,
	userId: string,
	weekStart: string
): ScheduledDay {
	const { date, rescheduled } = getThisWeek(db, userId, weekStart);
	return { weekStart, date, rescheduled };
}

/**
 * Reschedules the week starting `weekStart` (a Monday) to `date`, another day of that week. The
 * Usual Weekday is unchanged; a `date` on the Usual Weekday removes the override.
 */
export const PUT: RequestHandler = async ({ request, params, url }) => {
	const auth = await requireApiKey(request, 'family-worship:write');
	if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

	const parsed = await parseJsonBody(request, apiRescheduleWeekSchema);
	if (!parsed.ok) return parsed.response;

	return handleApiWrite(
		{
			apiKeyId: auth.apiKeyId,
			userId: auth.userId,
			method: 'PUT',
			path: url.pathname,
			action: 'family-worship:write'
		},
		async () => {
			const db = getDb();
			const result = rescheduleWeek(db, auth.userId, params.weekStart, parsed.data.date);
			if (!result.ok) throw familyWorshipApiError(result, 'reschedule');
			return scheduledDay(db, auth.userId, params.weekStart);
		},
		{ successStatus: 200, failureMessage: 'Failed to reschedule week' }
	);
};

/** Puts the week back on the Usual Weekday. */
export const DELETE: RequestHandler = async ({ request, params, url }) => {
	const auth = await requireApiKey(request, 'family-worship:write');
	if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

	return handleApiWrite(
		{
			apiKeyId: auth.apiKeyId,
			userId: auth.userId,
			method: 'DELETE',
			path: url.pathname,
			action: 'family-worship:write'
		},
		async () => {
			const db = getDb();
			const result = clearReschedule(db, auth.userId, params.weekStart);
			if (!result.ok) throw familyWorshipApiError(result, 'reschedule');
			return scheduledDay(db, auth.userId, params.weekStart);
		},
		{ successStatus: 200, failureMessage: 'Failed to clear the reschedule' }
	);
};
