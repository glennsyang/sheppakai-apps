import { createAuthFormHandler } from '@sheppakai/shared/auth-form-handler';
import { getBetterAuthErrorMessage } from '@sheppakai/shared/better-auth-errors';

import { logger } from '#lib/server/logger.js';

export { invalidAuthForm } from '@sheppakai/shared/auth-form-handler';

export const handleAuthFormAction = createAuthFormHandler({
	logger,
	getErrorMessage: getBetterAuthErrorMessage
});
