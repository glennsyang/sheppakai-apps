<script lang="ts">
	import UsersPage from '@sheppakai/admin-ui/UsersPage.svelte';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<UsersPage
	{data}
	removalNote="The recipes, pantry items, meal plans and shopping list items they added stay with the household."
/>
