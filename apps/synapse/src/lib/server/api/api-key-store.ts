import { createApiKeyStore } from '@sheppakai/shared/api-key-admin';

import { auth } from '../auth';
import { logger } from '../logger';

export const apiKeyStore = createApiKeyStore(auth, logger);
