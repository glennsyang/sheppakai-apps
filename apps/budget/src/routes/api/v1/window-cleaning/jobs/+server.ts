import { parseJsonBody, parseQuery } from '@sheppakai/shared/api-write';

import { handleApiWrite } from '#lib/server/api/handle-write.js';
import { requireApiKey } from '#lib/server/api/require-api-key.js';
import { apiError, apiSuccess } from '#lib/server/api/response.js';
import {
	apiCreateWindowCleaningJobSchema,
	apiWindowCleaningJobListQuerySchema
} from '#lib/server/api/schemas/window-cleaning-jobs.js';
import { windowCleaningJobQueries } from '#lib/server/db/queries/index.js';
import { logger } from '#lib/server/logger.js';
import { addJob } from '#lib/server/window-cleaning/customers.js';
import type { WindowCleaningJob } from '#lib/types.js';

import type { RequestHandler } from './$types';

// The job queries embed the whole customer row (the jobs page needs the email to send invoices).
// A jobs key, read or write, must not get the contact details that
// `windowCleaningCustomers:read` gates, so the API keeps only who the job is for.
function toApiJob({ customer, ...job }: WindowCleaningJob) {
	return { ...job, customer: customer && { id: customer.id, name: customer.name } };
}

export const GET: RequestHandler = async ({ request, url }) => {
	const auth = await requireApiKey(request, 'windowCleaningJobs:read');
	if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

	const parsed = parseQuery(url, apiWindowCleaningJobListQuerySchema);
	if (!parsed.ok) return parsed.response;

	const { customerId, month, year } = parsed.data;

	try {
		const jobs = customerId
			? await windowCleaningJobQueries.findByCustomer(customerId)
			: month && year
				? await windowCleaningJobQueries.findByMonth(month, year)
				: year
					? await windowCleaningJobQueries.findByYear(year)
					: await windowCleaningJobQueries.findAll();

		return apiSuccess(jobs.map(toApiJob));
	} catch (error) {
		logger.error('API: failed to list window cleaning jobs', error);
		return apiError('internal_error', 'Failed to load window cleaning jobs.', 500);
	}
};

export const POST: RequestHandler = async ({ request, url }) => {
	const auth = await requireApiKey(request, 'windowCleaningJobs:write');
	if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

	const parsed = await parseJsonBody(request, apiCreateWindowCleaningJobSchema);
	if (!parsed.ok) return parsed.response;

	return handleApiWrite(
		{
			apiKeyId: auth.apiKeyId,
			userId: auth.userId,
			method: 'POST',
			path: url.pathname,
			action: 'windowCleaningJobs:write'
		},
		async () => toApiJob(await addJob(parsed.data, auth.userId)),
		{ successStatus: 201, failureMessage: 'Failed to create window cleaning job' }
	);
};
