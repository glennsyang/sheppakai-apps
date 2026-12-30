<script lang="ts">
	import UsersPage from '@sheppakai/admin-ui/UsersPage.svelte';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<UsersPage
	{data}
	removalNote="Someone who has added budget or window cleaning records can't be removed: ban them instead."
/>
