export type ApiAuditEntry = {
	apiKeyId: string;
	userId: string;
	method: string;
	path: string;
	action: string;
	statusCode: number;
};

/** A logging failure is swallowed: it must never break the API response. */
export function createRecordApiWrite(deps: {
	insert: (entry: ApiAuditEntry) => Promise<unknown>;
	logger: { error(message: string, error?: unknown): void };
}) {
	const { insert, logger } = deps;

	return async function recordApiWrite(entry: ApiAuditEntry): Promise<void> {
		try {
			await insert(entry);
		} catch (error) {
			logger.error('Failed to write API audit log entry', error);
		}
	};
}

export type AdminApiLogEntry = {
	id: string;
	apiKeyId: string;
	apiKeyName: string | null;
	apiKeyExists: boolean;
	userId: string;
	user: { name: string | null; email: string };
	method: string;
	path: string;
	action: string;
	statusCode: number;
	createdAt: Date;
};

type ApiAuditLogRow = Omit<AdminApiLogEntry, 'apiKeyName' | 'apiKeyExists'>;

export const API_AUDIT_LOG_LIMIT = 500;

export function createListApiAuditEntries(deps: {
	findEntries: (limit: number) => Promise<ApiAuditLogRow[]>;
	findKeyNames: (ids: string[]) => Promise<{ id: string; name: string | null }[]>;
}) {
	const { findEntries, findKeyNames } = deps;

	return async function listApiAuditEntries(): Promise<AdminApiLogEntry[]> {
		const entries = await findEntries(API_AUDIT_LOG_LIMIT);

		// No FK to apiKey.id (the trail survives key revocation), so tolerate ids with no match.
		const apiKeyIds = [...new Set(entries.map((entry) => entry.apiKeyId))];
		const apiKeys = apiKeyIds.length > 0 ? await findKeyNames(apiKeyIds) : [];
		const apiKeyNamesById = new Map(apiKeys.map((key) => [key.id, key.name]));

		return entries.map((entry) => ({
			...entry,
			// The entries are serialized to the browser, so never pass on a whole user row.
			user: { name: entry.user.name, email: entry.user.email },
			apiKeyName: apiKeyNamesById.get(entry.apiKeyId) ?? null,
			apiKeyExists: apiKeyNamesById.has(entry.apiKeyId)
		}));
	};
}
