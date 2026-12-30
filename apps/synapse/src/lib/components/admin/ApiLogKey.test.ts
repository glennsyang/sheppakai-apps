import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';

import ApiLogKey from './ApiLogKey.svelte';

describe('ApiLogKey', () => {
	it('escapes HTML in the key name', () => {
		const { body } = render(ApiLogKey, {
			props: { name: '<img src=x onerror=alert(1)>', id: 'key-1', exists: true }
		});

		expect(body).toContain('&lt;img');
		expect(body).not.toContain('<img');
	});

	it('shows the id of a deleted key', () => {
		const { body } = render(ApiLogKey, { props: { name: null, id: 'key-1', exists: false } });

		expect(body).toContain('key-1');
		expect(body).toContain('Key no longer exists');
	});
});
