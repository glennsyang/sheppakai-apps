import { type ColumnDef, renderComponent } from '@tanstack/svelte-table';

import { formatDate } from './format-date';
import type { Features } from './table/features';
import SortButton from './table/SortButton.svelte';
import StackCell from './table/StackCell.svelte';
import StatusBadge from './table/StatusBadge.svelte';
import UserActionsCell from './UserActionsCell.svelte';
import type { AdminUser } from './users-load';

const isAdmin = (user: AdminUser) => user.envAdmin || user.role === 'admin';

export function createUsersColumns(
	currentUserId: string,
	removalNote: string
): ColumnDef<Features, AdminUser>[] {
	return [
		{
			id: 'user',
			header: ({ column }) =>
				renderComponent(SortButton, {
					columnName: 'User',
					onclick: column.getToggleSortingHandler()
				}),
			accessorFn: (row) => `${row.name} ${row.email}`,
			cell: ({ row }) =>
				renderComponent(StackCell, {
					primary: row.original.name || row.original.email,
					secondary: row.original.name ? row.original.email : null
				}),
			meta: { label: 'User', mobile: 'title' }
		},
		{
			id: 'role',
			header: 'Role',
			accessorFn: (row) => (isAdmin(row) ? 'Admin' : 'User'),
			cell: ({ row }) =>
				renderComponent(StatusBadge, {
					label: isAdmin(row.original) ? 'Admin' : 'User',
					tone: isAdmin(row.original) ? 'neutral' : 'muted',
					title: row.original.envAdmin ? 'Admin via ADMIN_USER_IDS' : undefined
				}),
			meta: { label: 'Role', mobile: 'detail' }
		},
		{
			id: 'status',
			header: 'Status',
			accessorFn: (row) => (row.banned ? 'Banned' : 'Active'),
			cell: ({ row: { original: user } }) =>
				renderComponent(
					StatusBadge,
					user.banned
						? {
								label: 'Banned',
								tone: 'negative',
								title: user.banReason ? `Banned: ${user.banReason}` : undefined
							}
						: { label: 'Active' }
				),
			meta: { label: 'Status', mobile: 'value' }
		},
		{
			accessorKey: 'createdAt',
			header: ({ column }) =>
				renderComponent(SortButton, {
					columnName: 'Joined',
					onclick: column.getToggleSortingHandler()
				}),
			cell: ({ row }) => formatDate(row.original.createdAt),
			meta: { label: 'Joined', mobile: 'detail' }
		},
		{
			id: 'actions',
			cell: ({ row }) =>
				renderComponent(UserActionsCell, { user: row.original, currentUserId, removalNote }),
			meta: { label: 'Actions', mobile: 'actions', align: 'end', width: 'w-12' }
		}
	];
}
