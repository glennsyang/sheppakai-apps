<script lang="ts">
	import { API_AUDIT_LOG_LIMIT } from '@sheppakai/shared/api-audit-log';

	import { columns } from './api-logs-columns';
	import type { ApiLogsData } from './api-logs-load';
	import LoadErrorBanner from './LoadErrorBanner.svelte';
	import SectionHeader from './SectionHeader.svelte';
	import DataTable from './table/DataTable.svelte';

	let { data }: { data: ApiLogsData } = $props();
</script>

<svelte:head>
	<title>API logs · Admin</title>
</svelte:head>

<SectionHeader
	title="API logs"
	description={`The latest ${API_AUDIT_LOG_LIMIT} writes made through the external API`}
/>

{#if data.loadError}
	<LoadErrorBanner message={data.loadError} />
{:else}
	<DataTable
		{columns}
		data={data.entries}
		defaultPageSize={20}
		defaultSorting={[{ id: 'createdAt', desc: true }]}
		searchPlaceholder="Search actions, paths or users…"
		emptyMessage="No API activity yet."
	/>
{/if}
