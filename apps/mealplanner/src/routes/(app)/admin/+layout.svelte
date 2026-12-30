<script lang="ts">
	import AdminLayout from '@sheppakai/admin-ui/AdminLayout.svelte';

	let { children } = $props();
</script>

<AdminLayout subtitle="Users and API access" class="px-5 pt-8 pb-12 sm:px-10 sm:pt-12">
	{@render children()}
</AdminLayout>
