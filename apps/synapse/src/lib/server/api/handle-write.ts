import { createHandleApiWrite } from '@sheppakai/shared/api-write';

import { logger } from '#lib/server/logger.js';

import { recordApiWrite } from './audit-log';

export const handleApiWrite = createHandleApiWrite({ recordApiWrite, logger });
