<script lang="ts">
	import AdminArchivedPersonsTable from '#lib/components/admin/AdminArchivedPersonsTable.svelte';
	import LoadErrorAlert from '#lib/components/shared/LoadErrorAlert.svelte';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Archived Members · Admin</title>
</svelte:head>

<LoadErrorAlert message={data.loadError} class="" />

<AdminArchivedPersonsTable people={data.archivedPeople} />
