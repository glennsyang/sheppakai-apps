import type { ApiKeyWithOwner } from '@sheppakai/shared/api-key-admin';
import { type ColumnDef, renderComponent } from '@tanstack/svelte-table';

import RevokeApiKey from './RevokeApiKey.svelte';
import type { Features } from './table/features';
import StackCell from './table/StackCell.svelte';
import StatusBadge from './table/StatusBadge.svelte';
import TagList from './table/TagList.svelte';

function scopesOf({ permissions }: ApiKeyWithOwner): string[] {
	return Object.entries(permissions ?? {}).flatMap(([resource, actions]) =>
		actions.map((action) => `${resource}:${action}`)
	);
}

const dateOrNever = (value: Date | null) =>
	value?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) ??
	'Never';

export const columns: ColumnDef<Features, ApiKeyWithOwner>[] = [
	{
		id: 'key',
		header: 'Key',
		accessorFn: (row) => `${row.name ?? ''} ${row.start ?? ''}`,
		cell: ({ row }) =>
			renderComponent(StackCell, {
				primary: row.original.name || '(unnamed)',
				secondary: row.original.start ? `${row.original.start}…` : null
			}),
		meta: { label: 'Key', mobile: 'title' }
	},
	{
		id: 'owner',
		header: 'Owner',
		accessorFn: (row) => `${row.ownerName} ${row.ownerEmail}`,
		cell: ({ row }) =>
			renderComponent(StackCell, {
				primary: row.original.ownerName,
				secondary: row.original.ownerEmail
			}),
		meta: { label: 'Owner', mobile: 'detail' }
	},
	{
		id: 'scopes',
		header: 'Scopes',
		accessorFn: (row) => scopesOf(row).join(' '),
		cell: ({ row }) => renderComponent(TagList, { tags: scopesOf(row.original) }),
		meta: { label: 'Scopes' }
	},
	{
		id: 'status',
		header: 'Status',
		accessorFn: (row) => (row.enabled ? 'Active' : 'Disabled'),
		cell: ({ row }) =>
			renderComponent(StatusBadge, {
				label: row.original.enabled ? 'Active' : 'Disabled',
				negative: !row.original.enabled
			}),
		meta: { label: 'Status', mobile: 'value' }
	},
	{
		accessorKey: 'expiresAt',
		header: 'Expires',
		cell: ({ row }) => dateOrNever(row.original.expiresAt),
		meta: { label: 'Expires' }
	},
	{
		accessorKey: 'lastRequest',
		header: 'Last used',
		cell: ({ row }) => dateOrNever(row.original.lastRequest),
		meta: { label: 'Last used', mobile: 'subvalue' }
	},
	{
		accessorKey: 'createdAt',
		header: 'Created',
		cell: ({ row }) => dateOrNever(row.original.createdAt),
		meta: { label: 'Created' }
	},
	{
		id: 'actions',
		cell: ({ row }) =>
			renderComponent(RevokeApiKey, {
				id: row.original.id,
				name: row.original.name || '(unnamed)'
			}),
		meta: { label: 'Actions', mobile: 'actions', align: 'end', width: 'w-12' }
	}
];
