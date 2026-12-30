import { page } from '$app/state';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';

import AdminLayout from './AdminLayout.svelte';

function renderAt(path: string) {
	page.url = new URL(path, 'https://app.example.com') as typeof page.url;
	const { body } = render(AdminLayout, {
		props: {
			subtitle: 'Accounts and API access',
			extraTabs: [{ href: '/admin/settings', label: 'Settings' }],
			children: createRawSnippet(() => ({ render: () => '<p>Section</p>' }))
		}
	});
	const links = [...body.matchAll(/<a\s([^>]*)>([^<]*)<\/a>/g)].map(([, attributes, label]) => ({
		label: label.trim(),
		href: /href="([^"]*)"/.exec(attributes)?.[1],
		current: attributes.includes('aria-current="page"')
	}));
	return { body, links };
}

describe('AdminLayout', () => {
	it("puts the app's own tabs between Users and the API tabs", () => {
		const { links } = renderAt('/admin/users');

		expect(links.map(({ label, href }) => [label, href])).toEqual([
			['Users', '/admin/users'],
			['Settings', '/admin/settings'],
			['API keys', '/admin/api-keys'],
			['API logs', '/admin/api-logs']
		]);
	});

	it('marks only the open section as current', () => {
		const { links } = renderAt('/admin/settings');

		expect(links.filter((link) => link.current).map((link) => link.label)).toEqual(['Settings']);
	});

	it('renders the heading, the subtitle and the section', () => {
		const { body } = renderAt('/admin/users');

		expect(body).toMatch(/<h1[^>]*>Admin<\/h1>/);
		expect(body).toContain('Accounts and API access');
		expect(body).toContain('<p>Section</p>');
	});
});
