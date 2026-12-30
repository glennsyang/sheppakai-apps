<script lang="ts">
	import AdminLayout from '@sheppakai/admin-ui/AdminLayout.svelte';

	let { children } = $props();

	const extraTabs = [
		{ href: '/admin/archived-goals', label: 'Archived goals' },
		{ href: '/admin/deleted-customers', label: 'Deleted customers' }
	];
</script>

<AdminLayout subtitle="Accounts, API access and recovery" {extraTabs}>
	{@render children()}
</AdminLayout>
