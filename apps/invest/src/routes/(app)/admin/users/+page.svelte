<script lang="ts">
	import UsersPage from '@sheppakai/admin-ui/UsersPage.svelte';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<UsersPage
	{data}
	removalNote="This also deletes their investment accounts, transactions, watchlist, alerts and analyses."
/>
