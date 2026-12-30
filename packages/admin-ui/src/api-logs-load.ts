import type { AdminApiLogEntry } from '@sheppakai/shared/api-audit-log';

export interface ApiLogsData {
	entries: AdminApiLogEntry[];
	loadError?: string;
}

export function createApiLogsLoad(deps: {
	/** Must throw or redirect for anyone who isn't an admin. */
	assertAdmin: (locals: App.Locals) => unknown;
	listApiAuditEntries: () => Promise<AdminApiLogEntry[]>;
	logger: { error(message: string, error?: unknown): void };
}) {
	const { assertAdmin, listApiAuditEntries, logger } = deps;

	return async function load({ locals }: { locals: App.Locals }): Promise<ApiLogsData> {
		// Layout and page loads run in parallel, so the layout's guard isn't enough here.
		assertAdmin(locals);

		try {
			return { entries: await listApiAuditEntries() };
		} catch (error) {
			logger.error('Failed to load API audit log', error);
			return {
				entries: [],
				loadError: 'Failed to load API logs. Please try refreshing the page.'
			};
		}
	};
}
