import { updateNameSchema } from '@sheppakai/shared/auth-schemas';

export { changePasswordSchema } from '@sheppakai/shared/auth-schemas';

export {
	banUserSchema,
	createUserSchema,
	setPasswordSchema,
	setRoleSchema
} from '@sheppakai/shared/admin-user-schemas';

export const updateProfileSchema = updateNameSchema;
