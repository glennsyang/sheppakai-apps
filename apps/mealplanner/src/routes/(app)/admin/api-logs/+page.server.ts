import { createApiLogsLoad } from '@sheppakai/admin-ui/api-logs-load';

import { assertAdmin } from '#lib/server/actions/auth-guard.js';
import { listApiAuditEntries } from '#lib/server/api/audit-log.js';
import { logger } from '#lib/server/logger.js';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = createApiLogsLoad({ assertAdmin, listApiAuditEntries, logger });
