import type { ColumnDef } from '@tanstack/table-core';

import { type Features, renderComponent } from '#lib/components/ui/data-table/index.js';

import DataTableSortButton from './DataTableSortButton.svelte';
import RoleBadge from './RoleBadge.svelte';
import StatusBadge from './StatusBadge.svelte';
import type { AdminUser } from './types';
import UsersTableActions from './users-table-actions.svelte';

export function makeColumns(currentUserId: string): ColumnDef<Features, AdminUser>[] {
	return [
		{
			accessorKey: 'email',
			header: ({ column }) =>
				renderComponent(DataTableSortButton, {
					columnName: 'Email',
					onclick: column.getToggleSortingHandler()
				})
		},
		{
			accessorKey: 'name',
			header: ({ column }) =>
				renderComponent(DataTableSortButton, {
					columnName: 'Name',
					onclick: column.getToggleSortingHandler()
				})
		},
		{
			accessorKey: 'role',
			header: 'Role',
			cell: ({ row }) =>
				renderComponent(RoleBadge, {
					role: row.original.role ?? 'user',
					envAdmin: row.original.envAdmin ?? false
				})
		},
		{
			accessorKey: 'status',
			header: 'Status',
			accessorFn: (row) => (row.banned ? 'Banned' : 'Active'),
			cell: ({ row }) => renderComponent(StatusBadge, { banned: row.original.banned ?? false })
		},
		{
			accessorKey: 'createdAt',
			header: 'Created',
			cell: ({ row }) => {
				return new Date(row.original.createdAt).toLocaleDateString();
			}
		},
		{
			id: 'actions',
			cell: ({ row }) => renderComponent(UsersTableActions, { user: row.original, currentUserId })
		}
	];
}
