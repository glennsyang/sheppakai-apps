import { isRedirect } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';

const { signInEmail, signOut, deleteByEndpoint } = vi.hoisted(() => ({
	signInEmail: vi.fn<(options: unknown) => Promise<unknown>>(async () => ({})),
	signOut: vi.fn<(options: unknown) => Promise<unknown>>(async () => ({})),
	deleteByEndpoint: vi.fn<(endpoint: string, userId?: string) => Promise<void>>(async () => {})
}));

vi.mock('#lib/server/auth.js', () => ({ auth: { api: { signInEmail, signOut } } }));
vi.mock('#lib/server/push/index.js', () => ({ pushSubscriptions: { deleteByEndpoint } }));
vi.mock('#lib/server/logger.js', () => ({ logger: { error: vi.fn<() => void>() } }));
vi.mock('#lib/server/rate-limiter.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/server/rate-limiter.js')>()),
	createAuthRateLimiter: () => ({ check: async () => ({ limited: false, retryAfter: 0 }) })
}));

import { POST_LOGIN_ROUTE } from '#lib/auth-routes.js';

import { actions } from '../../routes/(auth)/sign-in/+page.server';
import { actions as signOutActions } from '../../routes/(auth)/sign-out/+page.server';

// The (auth) page behaviour is tested in @sheppakai/shared/auth-route-actions; this checks the
// app's binding: its Better Auth instance and its post-login route.
describe('auth route actions — wiring', () => {
	it("signs in through this app's Better Auth instance and lands on its post-login route", async () => {
		const request = new Request('https://app.example.com/sign-in', {
			method: 'POST',
			body: new URLSearchParams({ email: 'user@example.com', password: 'correct-horse-battery' })
		});

		const err = await Promise.resolve(actions.default({ request } as never)).catch(
			(error: unknown) => error
		);

		expect(signInEmail).toHaveBeenCalledOnce();
		expect(isRedirect(err) && err.location).toBe(POST_LOGIN_ROUTE);
	});

	it("signing out deletes this device's push subscription, scoped to the signed-in user", async () => {
		const request = new Request('https://app.example.com/sign-out', {
			method: 'POST',
			body: new URLSearchParams({ endpoint: 'https://push.example.com/phone' })
		});

		const err = await Promise.resolve(
			signOutActions.default({ request, locals: { user: { id: 'user-a' } } } as never)
		).catch((error: unknown) => error);

		expect(deleteByEndpoint).toHaveBeenCalledWith('https://push.example.com/phone', 'user-a');
		expect(signOut).toHaveBeenCalledOnce();
		expect(isRedirect(err)).toBe(true);
	});
});
