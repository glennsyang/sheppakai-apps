import type { ComponentProps } from 'svelte';

import { renderComponent } from '#lib/components/ui/data-table/index.js';

import StackCell from './StackCell.svelte';
import StatusBadge from './StatusBadge.svelte';
import TagList from './TagList.svelte';

export const stackCell = (primary: string, secondary?: string | null, mono = false) =>
	renderComponent(StackCell, { primary, secondary, mono });

export const badgeCell = (props: ComponentProps<typeof StatusBadge>) =>
	renderComponent(StatusBadge, props);

export const tagListCell = (tags: string[]) => renderComponent(TagList, { tags });
