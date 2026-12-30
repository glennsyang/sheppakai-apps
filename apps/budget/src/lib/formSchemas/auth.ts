import { updateNameSchema } from '@sheppakai/shared/auth-schemas';

export {
	changePasswordSchema,
	passwordSchema,
	resendVerificationSchema,
	signInSchema
} from '@sheppakai/shared/auth-schemas';

export const updateProfileSchema = updateNameSchema;
