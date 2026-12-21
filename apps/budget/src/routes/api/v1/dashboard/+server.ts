import { parseQuery } from '@sheppakai/shared/api-write';

import { requireApiKey } from '#lib/server/api/require-api-key.js';
import { apiError, apiSuccess } from '#lib/server/api/response.js';
import { apiDashboardQuerySchema } from '#lib/server/api/schemas/dashboard.js';
import { getDashboardSummary } from '#lib/server/dashboard/summary.js';
import { logger } from '#lib/server/logger.js';

import type { RequestHandler } from './$types';

type DashboardSummary = Awaited<ReturnType<typeof getDashboardSummary>>;

// The page load needs the raw expense and budget rows, but `dashboard:read` grants summary
// numbers only: expense rows are gated by `transactions:read` and budget rows by `budgets:read`.
function withoutRecordRows(summary: DashboardSummary) {
	if (summary.mode === 'yearly') {
		const { actualExpenses: _expenses, allYearBudgets: _budgets, ...rest } = summary;
		return rest;
	}
	const { actualExpenses: _expenses, plannedExpenses: _budgets, ...rest } = summary;
	return rest;
}

export const GET: RequestHandler = async ({ request, url }) => {
	const auth = await requireApiKey(request, 'dashboard:read');
	if (!auth.ok) return apiError(auth.code, auth.message, auth.status);

	const parsed = parseQuery(url, apiDashboardQuerySchema);
	if (!parsed.ok) return parsed.response;

	try {
		const summary = await getDashboardSummary(url);
		return apiSuccess(withoutRecordRows(summary));
	} catch (error) {
		logger.error('API: failed to load dashboard summary', error);
		return apiError('internal_error', 'Failed to load dashboard summary.', 500);
	}
};
