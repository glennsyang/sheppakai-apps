import type { AdminApiLogEntry } from '@sheppakai/shared/api-audit-log';
import type { ColumnDef } from '@tanstack/table-core';
import { createRawSnippet } from 'svelte';

import {
	type Features,
	renderComponent,
	renderSnippet
} from '#lib/components/ui/data-table/index.js';

import ApiLogKey from './ApiLogKey.svelte';
import DataTableSortButton from './DataTableSortButton.svelte';

export const columns: ColumnDef<Features, AdminApiLogEntry>[] = [
	{
		accessorKey: 'createdAt',
		header: ({ column }) =>
			renderComponent(DataTableSortButton, {
				columnName: 'Created',
				onclick: column.getToggleSortingHandler()
			}),
		cell: ({ row }) => new Date(row.original.createdAt).toLocaleString()
	},
	{
		accessorKey: 'user',
		header: ({ column }) =>
			renderComponent(DataTableSortButton, {
				columnName: 'User',
				onclick: column.getToggleSortingHandler()
			}),
		accessorFn: (row) => row.user.email,
		cell: ({ row }) => row.original.user.name || row.original.user.email
	},
	{
		accessorKey: 'apiKeyId',
		header: 'API Key',
		cell: ({ row }) =>
			renderComponent(ApiLogKey, {
				name: row.original.apiKeyName,
				id: row.original.apiKeyId,
				exists: row.original.apiKeyExists
			})
	},
	{
		accessorKey: 'method',
		header: 'Method'
	},
	{
		accessorKey: 'path',
		header: 'Path'
	},
	{
		accessorKey: 'action',
		header: 'Action'
	},
	{
		accessorKey: 'statusCode',
		header: 'Status',
		cell: ({ row }) => {
			const statusSnippet = createRawSnippet<[number]>((getStatus) => {
				const status = getStatus();
				const colorClass = status >= 400 ? 'text-destructive' : 'text-pen-fitness';
				return {
					render: () => `<span class="font-medium ${colorClass}">${status}</span>`
				};
			});
			return renderSnippet(statusSnippet, row.original.statusCode);
		}
	}
];
