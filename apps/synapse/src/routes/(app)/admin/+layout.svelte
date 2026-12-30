<script lang="ts">
	import AdminLayout from '@sheppakai/admin-ui/AdminLayout.svelte';

	let { children } = $props();

	const extraTabs = [{ href: '/admin/archived-members', label: 'Archived Members' }];
</script>

<AdminLayout
	subtitle="Users, archived group members and API access"
	{extraTabs}
	class="py-0 sm:py-0"
>
	{@render children()}
</AdminLayout>
