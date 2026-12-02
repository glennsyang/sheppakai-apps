<script lang="ts">
	import { navigating, page } from '$app/state';

	import AppSidebar from '#lib/components/AppSidebar.svelte';
	import LoadingSpinner from '#lib/components/LoadingSpinner.svelte';
	import MobileTabBar from '#lib/components/MobileTabBar.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import { classifyNavigation } from '#lib/utils/navigation.js';

	import { sidebarData } from './sidebarData';

	import '../../app.css';

	let { data, children } = $props();

	// Only a genuine route change replaces the page. Same-route navigations (query-string
	// changes) keep the page mounted so it can skeleton in place.
	let isCrossRouteNavigation = $derived(
		classifyNavigation(navigating.to?.route.id, page.route.id) === 'cross-route'
	);
</script>

<Sidebar.Provider style="--header-height: calc(var(--spacing) * 12);">
	{#if data.user}
		<AppSidebar {sidebarData} user={data.user} isAdmin={data.isAdmin} />
		<Sidebar.Inset>
			<SiteHeader {sidebarData} />
			<!-- Phones navigate from the bottom tab bar, so leave room for it under the content. -->
			<main
				class="flex flex-1 flex-col space-y-4 p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:px-6 md:py-2 lg:px-8"
			>
				{#if isCrossRouteNavigation}
					<LoadingSpinner fullScreen={true} size="lg" />
				{:else}
					{@render children()}
				{/if}
			</main>
		</Sidebar.Inset>
		<MobileTabBar {sidebarData} user={data.user} isAdmin={data.isAdmin} />
	{/if}
</Sidebar.Provider>
