import type { AdminApiLogEntry } from '@sheppakai/shared/api-audit-log';
import { type ColumnDef, renderComponent } from '@tanstack/svelte-table';

import type { Features } from './table/features';
import SortButton from './table/SortButton.svelte';
import StackCell from './table/StackCell.svelte';
import StatusBadge from './table/StatusBadge.svelte';

function formatTimestamp(createdAt: Date): string {
	return createdAt.toLocaleString('en-US', {
		month: 'short',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	});
}

export const columns: ColumnDef<Features, AdminApiLogEntry>[] = [
	{
		accessorKey: 'createdAt',
		header: ({ column }) =>
			renderComponent(SortButton, {
				columnName: 'When',
				onclick: column.getToggleSortingHandler()
			}),
		cell: ({ row }) => formatTimestamp(row.original.createdAt),
		meta: { label: 'When', mobile: 'detail', width: 'w-40' }
	},
	{
		accessorKey: 'action',
		header: 'Action',
		meta: { label: 'Action', mobile: 'title' }
	},
	{
		id: 'request',
		header: 'Request',
		accessorFn: (row) => `${row.method} ${row.path}`,
		cell: ({ row }) =>
			renderComponent(StackCell, {
				primary: `${row.original.method} ${row.original.path}`,
				mono: true
			}),
		meta: { label: 'Request', mobile: 'detail' }
	},
	{
		id: 'user',
		header: ({ column }) =>
			renderComponent(SortButton, {
				columnName: 'User',
				onclick: column.getToggleSortingHandler()
			}),
		accessorFn: (row) => row.user.email,
		cell: ({ row }) => row.original.user.name || row.original.user.email,
		meta: { label: 'User' }
	},
	{
		id: 'apiKey',
		header: 'API key',
		accessorFn: (row) => row.apiKeyName ?? row.apiKeyId,
		cell: ({ row }) =>
			row.original.apiKeyExists
				? row.original.apiKeyName || '(unnamed)'
				: renderComponent(StackCell, {
						primary: row.original.apiKeyId,
						secondary: 'Key no longer exists',
						mono: true
					}),
		meta: { label: 'API key' }
	},
	{
		accessorKey: 'statusCode',
		header: 'Status',
		cell: ({ row }) =>
			renderComponent(StatusBadge, {
				label: `${row.original.statusCode}`,
				tone: row.original.statusCode >= 400 ? 'negative' : 'muted'
			}),
		meta: { label: 'Status', mobile: 'value', align: 'end', width: 'w-20' }
	}
];
