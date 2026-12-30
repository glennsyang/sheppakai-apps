// Client-safe (zod only).
import { z } from 'zod';

import { passwordSchema } from './auth-schemas';

/** Mirrors `defaultRole` / `adminRoles` in `auth-config`. */
const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Here, not in `./welcome`, so the admin page can show it: that module is server-only. */
export const WELCOME_LINK_TTL_HOURS = 24;

const userIdField = z.string().min(1, 'User ID is required');

export const adminUserIdSchema = z.object({
	userId: userIdField
});

export const setRoleSchema = z.object({
	userId: userIdField,
	role: z.enum(USER_ROLES)
});

export const banUserSchema = z.object({
	userId: userIdField,
	banReason: z.string().trim().max(500, 'Reason must be at most 500 characters').optional()
});

export const setPasswordSchema = z.object({
	userId: userIdField,
	newPassword: passwordSchema
});

export const createUserSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, 'Name is required')
		.max(100, 'Name must be at most 100 characters'),
	// Normalise before validating: z.email() checks the format before any .trim().
	email: z
		.string()
		.trim()
		.toLowerCase()
		.max(254, 'Email must be at most 254 characters')
		.pipe(z.email('Enter a valid email address')),
	role: z.enum(USER_ROLES).default('user')
});
