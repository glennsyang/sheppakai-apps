<script lang="ts">
	import UsersPage from '@sheppakai/admin-ui/UsersPage.svelte';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<UsersPage
	{data}
	removalNote="This also deletes all of their data: journal, tasks, group members, fitness and everything else."
/>
