import { createListApiAuditEntries } from '@sheppakai/shared/api-audit-log';
import { desc, inArray } from 'drizzle-orm';

// The shared API audit log, reading this app's `api_audit_log` table.
import { getDb } from '#lib/server/db/index.js';
import { apiAuditLog, apiKey } from '#lib/server/db/schema/index.js';

export const listApiAuditEntries = createListApiAuditEntries({
	findEntries: (limit) =>
		getDb().query.apiAuditLog.findMany({
			// Page loads serialize these rows to the browser, so never the whole user row.
			with: { user: { columns: { id: true, name: true, email: true } } },
			orderBy: [desc(apiAuditLog.createdAt)],
			limit
		}),
	findKeyNames: (ids) =>
		getDb().select({ id: apiKey.id, name: apiKey.name }).from(apiKey).where(inArray(apiKey.id, ids))
});
