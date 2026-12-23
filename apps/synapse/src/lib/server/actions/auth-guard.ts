import { ADMIN_USER_IDS } from '$app/env/private';
import { createAdminGuards } from '@sheppakai/shared/auth-guard';

export { getUser, requireAuth } from '@sheppakai/shared/auth-guard';

export const { isAdminUser, isEnvAdmin, requireAdmin, assertAdmin } = createAdminGuards(
	() => ADMIN_USER_IDS
);
