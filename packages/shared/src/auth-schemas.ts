import { z } from 'zod';

const PASSWORDS_DONT_MATCH = "Passwords don't match";

// Must match the limit in `./name-guard`, which guards direct /api/auth/* writes.
const MAX_NAME_LENGTH = 100;

/** Length only, per NIST SP 800-63B. Must match `minPasswordLength` in `./auth-config`. */
export const passwordSchema = z.string().min(12, 'Password must be at least 12 characters');

export const emailField = z.email('Please enter a valid email address');

export const signInSchema = z.object({
	email: emailField,
	password: z.string().min(1, 'Password is required')
});

const emailOnlySchema = z.object({
	email: emailField
});

export const resendVerificationSchema = emailOnlySchema;

export const forgotPasswordSchema = emailOnlySchema;

export const resetPasswordSchema = z
	.object({
		password: passwordSchema,
		confirmPassword: z.string().min(1, 'Please confirm your password'),
		token: z.string().optional()
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: PASSWORDS_DONT_MATCH,
		path: ['confirmPassword']
	});

export const changePasswordSchema = z
	.object({
		currentPassword: z.string().min(1, 'Current password is required'),
		newPassword: passwordSchema,
		confirmPassword: z.string().min(1, 'Please confirm your password')
	})
	.refine((data) => data.newPassword === data.confirmPassword, {
		message: PASSWORDS_DONT_MATCH,
		path: ['confirmPassword']
	});

export const updateNameSchema = z.object({
	name: z
		.string()
		.min(1, 'Name is required')
		.max(MAX_NAME_LENGTH, `Name must be at most ${MAX_NAME_LENGTH} characters`)
});
