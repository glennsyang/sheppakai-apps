<!--
	PROTOTYPE (wayfinder #452, Dashboard and holdings view). Never merge to main.
	Three variants of the apps/invest dashboard on fake data, hosted in budget's shell
	because apps/invest has no SvelteKit app yet. Switch with ?variant=A|B|C or the ←/→ bar.
-->
<script lang="ts">
	import { page } from '$app/state';

	import PrototypeSwitcher from './PrototypeSwitcher.svelte';
	import VariantA from './VariantA.svelte';
	import VariantB from './VariantB.svelte';
	import VariantC from './VariantC.svelte';

	const variants = [
		{ key: 'A', name: 'Hero + account sections' },
		{ key: 'B', name: 'One holdings table + tabs' },
		{ key: 'C', name: 'Daily briefing' }
	];

	let variant = $derived(page.url.searchParams.get('variant') ?? 'A');
</script>

<svelte:head><title>PROTOTYPE · Invest dashboard</title></svelte:head>

{#if variant === 'A'}
	<VariantA />
{:else if variant === 'B'}
	<VariantB />
{:else}
	<VariantC />
{/if}

<PrototypeSwitcher {variants} />
