import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';

import RowActionsMenu from './RowActionsMenu.svelte';

describe('RowActionsMenu', () => {
	it('labels the icon-only trigger for screen readers', () => {
		const html = render(RowActionsMenu, {
			props: { onEdit: () => {}, onDelete: () => {} }
		}).body;

		expect(html).toContain('<span class="sr-only">Open menu</span>');
	});
});
