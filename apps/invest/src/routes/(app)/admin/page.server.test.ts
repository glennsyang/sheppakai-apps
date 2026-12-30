import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ ADMIN_USER_IDS: '' }));

import { load } from './+page.server';

const URL_ = 'https://invest.example.com/admin';

// Sentry's Vite plugin wraps `load` and reads `event.request`/`url`/`route`.
const loadEvent = (role: string) =>
	({
		locals: { user: { id: 'u1', role } },
		request: new Request(URL_),
		url: new URL(URL_),
		route: { id: '/(app)/admin' }
	}) as never;

describe('admin index load', () => {
	it('sends an admin to the Users page', async () => {
		await expect(load(loadEvent('admin'))).rejects.toMatchObject({
			status: 302,
			location: '/admin/users'
		});
	});

	it('refuses a non-admin', async () => {
		await expect(load(loadEvent('user'))).rejects.toMatchObject({ status: 403 });
	});
});
