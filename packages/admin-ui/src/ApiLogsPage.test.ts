import type { AdminApiLogEntry } from '@sheppakai/shared/api-audit-log';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';

import ApiLogsPage from './ApiLogsPage.svelte';

const MARKUP = '<img src=x onerror=alert(1)>';

function entry(overrides: Partial<AdminApiLogEntry> = {}): AdminApiLogEntry {
	return {
		id: 'log-1',
		apiKeyId: 'key-1',
		apiKeyName: 'CI script',
		apiKeyExists: true,
		userId: 'user-1',
		user: { name: 'Ada', email: 'ada@example.com' },
		method: 'POST',
		path: '/api/v1/tasks',
		action: 'tasks:write',
		statusCode: 201,
		createdAt: new Date('2026-06-15T12:00:00Z'),
		...overrides
	};
}

const bodyOf = (entries: AdminApiLogEntry[], loadError?: string) =>
	render(ApiLogsPage, { props: { data: { entries, loadError } } }).body;

describe('ApiLogsPage', () => {
	it('shows who wrote what, with which key', () => {
		const body = bodyOf([entry()]);

		for (const text of ['Ada', 'CI script', 'POST /api/v1/tasks', 'tasks:write', '201']) {
			expect(body).toContain(text);
		}
	});

	it('falls back to the email for a user with no name', () => {
		expect(bodyOf([entry({ user: { name: '', email: 'ada@example.com' } })])).toContain(
			'ada@example.com'
		);
	});

	it('labels an unnamed key, and shows the id of one that is gone', () => {
		expect(bodyOf([entry({ apiKeyName: null })])).toContain('(unnamed)');

		const gone = bodyOf([entry({ apiKeyName: null, apiKeyExists: false })]);
		expect(gone).toContain('key-1');
		expect(gone).toContain('Key no longer exists');
	});

	it.each<[string, Partial<AdminApiLogEntry>]>([
		['key name', { apiKeyName: MARKUP }],
		['deleted key id', { apiKeyId: MARKUP, apiKeyExists: false }],
		['user name', { user: { name: MARKUP, email: 'ada@example.com' } }],
		['user email', { user: { name: null, email: MARKUP } }],
		['action', { action: MARKUP }],
		['method', { method: MARKUP }],
		['path', { path: MARKUP }]
	])('escapes HTML in the %s', (_field, overrides) => {
		const body = bodyOf([entry(overrides)]);

		expect(body).toContain('&lt;img');
		expect(body).not.toContain('<img');
	});

	it('lists the newest write first', () => {
		const body = bodyOf([
			entry({ id: 'a', action: 'first-write', createdAt: new Date('2026-06-01T12:00:00Z') }),
			entry({ id: 'b', action: 'second-write', createdAt: new Date('2026-06-02T12:00:00Z') })
		]);

		expect(body.indexOf('second-write')).toBeLessThan(body.indexOf('first-write'));
	});

	it('says so when nothing was logged', () => {
		expect(bodyOf([])).toContain('No API activity yet.');
	});

	it('shows a load error instead of an empty table', () => {
		const body = bodyOf([], 'Failed to load API logs.');

		expect(body).toMatch(/role="alert"/);
		expect(body).toContain('Failed to load API logs.');
		expect(body).not.toContain('No API activity yet.');
	});
});
