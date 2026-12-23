// Declared here so the table components don't depend on better-auth's internal generics.
export interface AdminUser {
	id: string;
	name: string;
	email: string;
	emailVerified: boolean;
	image?: string | null;
	role?: string | null;
	envAdmin?: boolean;
	banned?: boolean | null;
	banReason?: string | null;
	banExpires?: Date | string | null;
	createdAt: Date | string;
	updatedAt: Date | string;
}
