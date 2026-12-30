import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';

import type { AdminUser } from './users-load';
import UsersPage from './UsersPage.svelte';

const MARKUP = '<img src=x onerror=alert(1)>';

function user(overrides: Partial<AdminUser> = {}): AdminUser {
	return {
		id: 'user-1',
		name: 'Ada',
		email: 'ada@example.com',
		role: 'user',
		envAdmin: false,
		banned: false,
		banReason: null,
		createdAt: new Date('2026-06-15T12:00:00Z'),
		sessions: [],
		...overrides
	};
}

function bodyOf(users: AdminUser[], loadError?: string) {
	return render(UsersPage, {
		props: {
			data: { users, currentUserId: 'admin-1', loadError },
			removalNote: 'Their data is deleted too.'
		}
	}).body;
}

describe('UsersPage', () => {
	it('shows each user with their role, status and join date', () => {
		const body = bodyOf([user()]);

		for (const text of ['Ada', 'ada@example.com', 'User', 'Active', 'Jun 15, 2026']) {
			expect(body).toContain(text);
		}
	});

	it('gives every other user an actions menu', () => {
		const body = bodyOf([user()]);

		expect(body).toContain('aria-label="Actions for ada@example.com"');
		expect(body).not.toMatch(/>you</);
	});

	it('shows "you" and no actions on the admin\'s own row', () => {
		const body = bodyOf([user({ id: 'admin-1' })]);

		expect(body).toMatch(/>you</);
		expect(body).not.toContain('Actions for');
	});

	it('shows an ADMIN_USER_IDS admin as an admin whatever their role, and says why', () => {
		const body = bodyOf([user({ envAdmin: true })]);

		expect(body).toMatch(/title="Admin via ADMIN_USER_IDS"[^>]*>\s*Admin/);
	});

	it('marks a banned user, with the reason', () => {
		expect(bodyOf([user({ banned: true, banReason: 'spam' })])).toMatch(
			/title="Banned: spam"[^>]*>\s*Banned/
		);
	});

	it.each<[string, Partial<AdminUser>]>([
		['name', { name: MARKUP }],
		['email', { email: MARKUP }],
		['ban reason', { banned: true, banReason: `"${MARKUP}` }]
	])('escapes HTML in the %s', (_field, overrides) => {
		const body = bodyOf([user(overrides)]);

		expect(body).toContain('&lt;img');
		expect(body).not.toMatch(/title="Banned: "/);
	});

	it('shows a load error instead of an empty table', () => {
		const body = bodyOf([], 'Failed to load users.');

		expect(body).toMatch(/role="alert"/);
		expect(body).toContain('Failed to load users.');
		expect(body).not.toContain('No users yet.');
	});
});
