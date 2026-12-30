<script lang="ts">
	import AdminLayout from '@sheppakai/admin-ui/AdminLayout.svelte';

	let { children } = $props();

	const extraTabs = [{ href: '/admin/settings', label: 'Settings' }];
</script>

<AdminLayout subtitle="Users, App settings and API access" {extraTabs}>
	{@render children()}
</AdminLayout>
