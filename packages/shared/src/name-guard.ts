import { APIError } from 'better-auth/api';

export const MAX_NAME_LENGTH = 100;

/** `/api/auth/update-user` and admin `createUser` bypass the profile form's cap. */
export async function assertNameLength(data: { name?: string | null }): Promise<void> {
	if (typeof data.name === 'string' && data.name.length > MAX_NAME_LENGTH) {
		throw new APIError('BAD_REQUEST', {
			message: `Name must be at most ${MAX_NAME_LENGTH} characters`
		});
	}
}
