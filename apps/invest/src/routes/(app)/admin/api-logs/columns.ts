import type { AdminApiLogEntry } from '@sheppakai/shared/api-audit-log';
import type { ColumnDef } from '@tanstack/table-core';

import { badgeCell, stackCell } from '#lib/components/table/cells.js';
import type { Features } from '#lib/components/ui/data-table/index.js';

function formatAuditTimestamp(createdAt: Date): string {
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
		header: 'When',
		cell: ({ row }) => formatAuditTimestamp(row.original.createdAt),
		meta: { mobile: 'detail', width: 'w-40' }
	},
	{
		accessorKey: 'action',
		header: 'Action',
		meta: { mobile: 'title' }
	},
	{
		id: 'request',
		header: 'Request',
		accessorFn: (row) => `${row.method} ${row.path}`,
		cell: ({ row }) => stackCell(`${row.original.method} ${row.original.path}`, null, true),
		meta: { mobile: 'detail' }
	},
	{
		accessorKey: 'user',
		header: 'User',
		accessorFn: (row) => row.user.email,
		cell: ({ row }) => row.original.user.name ?? row.original.user.email
	},
	{
		accessorKey: 'apiKeyId',
		header: 'API key',
		accessorFn: (row) => row.apiKeyName ?? row.apiKeyId,
		cell: ({ row }) =>
			row.original.apiKeyExists
				? row.original.apiKeyName || '(unnamed)'
				: stackCell(row.original.apiKeyId, 'Key no longer exists', true)
	},
	{
		accessorKey: 'statusCode',
		header: 'Status',
		cell: ({ row }) =>
			badgeCell({
				label: String(row.original.statusCode),
				tone: row.original.statusCode >= 400 ? 'negative' : 'muted'
			}),
		meta: { mobile: 'value', align: 'end', width: 'w-20' }
	}
];
