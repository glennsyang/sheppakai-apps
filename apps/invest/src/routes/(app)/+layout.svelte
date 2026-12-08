<script lang="ts">
	import { navigating, page } from '$app/state';

	import AppBand from '#lib/components/AppBand.svelte';
	import LoadingSpinner from '#lib/components/LoadingSpinner.svelte';
	import MobileTabBar from '#lib/components/MobileTabBar.svelte';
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

{#if data.user}
	<div class="flex min-h-dvh flex-col">
		<AppBand {sidebarData} user={data.user} isAdmin={data.isAdmin} publication={data.publication} />
		<!-- Phones navigate from the bottom tab bar, so leave room for it under the content. -->
		<main
			class="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:px-6 md:pb-12 lg:px-8"
		>
			{#if isCrossRouteNavigation}
				<LoadingSpinner fullScreen={true} size="lg" />
			{:else}
				{@render children()}
			{/if}
		</main>
		<MobileTabBar {sidebarData} user={data.user} isAdmin={data.isAdmin} />
	</div>
{/if}
