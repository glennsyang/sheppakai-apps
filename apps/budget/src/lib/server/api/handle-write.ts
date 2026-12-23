import { createHandleApiWrite } from '@sheppakai/shared/api-write';

import { logger } from '#lib/server/logger.js';

import { recordApiWrite } from './audit-log';
import { withPublicUsers } from './public-user';

const sharedHandleApiWrite = createHandleApiWrite({ recordApiWrite, logger });

export const handleApiWrite: typeof sharedHandleApiWrite = (context, perform, options) =>
	sharedHandleApiWrite(context, async () => withPublicUsers(await perform()), options);
