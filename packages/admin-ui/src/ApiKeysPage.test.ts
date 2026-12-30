import type { ApiKeyWithOwner, CreateApiKeyInput } from '@sheppakai/shared/api-key-admin';
import { render } from 'svelte/server';
import type { SuperValidated } from 'sveltekit-superforms';
import { describe, expect, it } from 'vitest';

import ApiKeysPage from './ApiKeysPage.svelte';

const MARKUP = '<img src=x onerror=alert(1)>';

function key(overrides: Partial<ApiKeyWithOwner> = {}): ApiKeyWithOwner {
	return {
		id: 'key-1',
		name: 'CI script',
		start: 'abc123',
		enabled: true,
		permissions: { tasks: ['read', 'write'] },
		expiresAt: null,
		createdAt: new Date('2026-06-15T12:00:00Z'),
		lastRequest: null,
		ownerId: 'user-1',
		ownerName: 'Ada',
		ownerEmail: 'ada@example.com',
		...overrides
	};
}

function bodyOf(
	apiKeys: ApiKeyWithOwner[],
	{
		loadError,
		expiresInDays,
		errors = {}
	}: {
		loadError?: string;
		expiresInDays?: number;
		errors?: SuperValidated<CreateApiKeyInput>['errors'];
	} = {}
) {
	const createForm = {
		id: 'createApiKey',
		valid: false,
		posted: false,
		errors,
		data: { name: '', scopes: [], expiresInDays }
	};
	return render(ApiKeysPage, {
		props: { scopes: ['pantry:read', 'pantry:write'], data: { apiKeys, createForm, loadError } }
	}).body;
}

describe('ApiKeysPage', () => {
	it("offers the app's own scopes", () => {
		const body = bodyOf([]);

		expect(body).toContain('pantry:read');
		expect(body).toContain('pantry:write');
	});

	it('shows each key with its owner, scopes and status', () => {
		const body = bodyOf([key()]);

		for (const text of [
			'CI script',
			'abc123…',
			'Ada',
			'ada@example.com',
			'tasks:read',
			'tasks:write',
			'Active',
			'Never',
			'Jun 15, 2026'
		]) {
			expect(body).toContain(text);
		}
	});

	it('marks a disabled key and labels an unnamed one', () => {
		const body = bodyOf([key({ enabled: false, name: null })]);

		expect(body).toContain('Disabled');
		expect(body).toContain('(unnamed)');
	});

	it.each<[string, Partial<ApiKeyWithOwner>]>([
		['key name', { name: MARKUP }],
		['owner name', { ownerName: MARKUP }],
		['owner email', { ownerEmail: MARKUP }],
		['scopes', { permissions: { [MARKUP]: ['read'] } }]
	])('escapes HTML in the %s', (_field, overrides) => {
		const body = bodyOf([key(overrides)]);

		expect(body).toContain('&lt;img');
		expect(body).not.toContain('<img');
	});

	it('says a key without an expiry never expires, unless the app gives every key one', () => {
		expect(bodyOf([])).toContain('Leave empty for a key that never expires.');

		const expiring = bodyOf([], { expiresInDays: 90 });
		expect(expiring).toContain('Every key expires. Leave empty for 90 days.');
		expect(expiring).not.toContain('never expires');
	});

	it('ties each field error to its field', () => {
		const body = bodyOf([], {
			errors: {
				name: ['Name is required'],
				scopes: { _errors: ['Select at least one scope'] },
				expiresInDays: ['Enter a whole number of days from 1 to 365']
			}
		});

		expect(body).toMatch(/id="key-name-error"[^>]*>Name is required/);
		expect(body).toMatch(/id="key-scopes-error"[^>]*>Select at least one scope/);
		expect(body).toMatch(/id="key-expires-error"[^>]*>Enter a whole number/);
		for (const id of ['key-name-error', 'key-scopes-error', 'key-expires-hint key-expires-error']) {
			expect(body).toContain(`aria-describedby="${id}"`);
		}
	});

	it('offers search only once there are more than ten keys', () => {
		const keys = Array.from({ length: 11 }, (_, i) => key({ id: `key-${i}` }));

		expect(bodyOf(keys.slice(0, 10))).not.toContain('type="search"');
		expect(bodyOf(keys)).toContain('type="search"');
	});

	it('says so when there are no keys', () => {
		expect(bodyOf([])).toContain('No API keys yet.');
	});

	it('shows a load error instead of an empty table', () => {
		const body = bodyOf([], { loadError: 'Failed to load API keys.' });

		expect(body).toMatch(/role="alert"/);
		expect(body).toContain('Failed to load API keys.');
		expect(body).not.toContain('No API keys yet.');
	});
});
