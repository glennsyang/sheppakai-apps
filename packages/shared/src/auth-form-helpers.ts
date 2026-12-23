import { redirect } from '@sveltejs/kit';
import { zod4 } from 'sveltekit-superforms/adapters';
import { superValidate } from 'sveltekit-superforms/server';
import type { ZodType } from 'zod';

type AuthSchema = ZodType<Record<string, unknown>>;

export function createRedirectIfAuthenticated(postLoginRoute: string) {
	return function redirectIfAuthenticated(user: App.Locals['user']): void {
		if (user) {
			throw redirect(302, postLoginRoute);
		}
	};
}

/**
 * Never reflect query-string text into the banner: a `?message=` link would let anyone put their
 * own text on the real domain.
 */
export async function createAuthLoadForm<TSchema extends AuthSchema>(schema: TSchema) {
	return superValidate(zod4(schema));
}
