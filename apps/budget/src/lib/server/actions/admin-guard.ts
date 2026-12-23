import { createAdminFormAction } from '@sheppakai/shared/admin-form-action';

import { isAdminUser } from './auth-guard';

export const adminFormAction = createAdminFormAction(isAdminUser);
