<script lang="ts">
	import CreateUserDialog from './CreateUserDialog.svelte';
	import LoadErrorBanner from './LoadErrorBanner.svelte';
	import SectionHeader from './SectionHeader.svelte';
	import DataTable from './table/DataTable.svelte';
	import { createUsersColumns } from './users-columns';
	import type { UsersData } from './users-load';

	interface Props {
		data: UsersData;
		/** What happens to a removed user's data in this app, as a full sentence. */
		removalNote: string;
	}

	let { data, removalNote }: Props = $props();

	const columns = $derived(createUsersColumns(data.currentUserId, removalNote));
</script>

<svelte:head>
	<title>Users · Admin</title>
</svelte:head>

<SectionHeader title="Users" description="Accounts, roles and access">
	{#snippet actions()}
		<CreateUserDialog />
	{/snippet}
</SectionHeader>

{#if data.loadError}
	<LoadErrorBanner message={data.loadError} />
{:else}
	<DataTable
		{columns}
		data={data.users}
		defaultPageSize={10}
		defaultSorting={[{ id: 'user', desc: false }]}
		searchPlaceholder="Search users…"
		emptyMessage="No users yet."
	/>
{/if}
