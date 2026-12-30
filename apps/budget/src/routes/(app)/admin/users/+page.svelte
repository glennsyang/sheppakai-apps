<script lang="ts">
	import UsersPage from '@sheppakai/admin-ui/UsersPage.svelte';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<UsersPage
	{data}
	removalNote="If they have added budget or window cleaning records, or deleted a customer, this fails but still signs them out and deletes their password: ban them instead."
/>
