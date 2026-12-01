<!-- PROTOTYPE (wayfinder #452). Floating variant switcher, never merge to main. -->
<script lang="ts">
	const dev = import.meta.env.DEV;
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	let { variants }: { variants: { key: string; name: string }[] } = $props();

	let current = $derived(page.url.searchParams.get('variant') ?? variants[0].key);
	let index = $derived(Math.max(0, variants.findIndex((v) => v.key === current)));

	function go(step: number) {
		const next = variants[(index + step + variants.length) % variants.length];
		const url = new URL(page.url.href);
		url.searchParams.set('variant', next.key);
		goto(url, { replace: true, reset: false });
	}

	function onkeydown(e: KeyboardEvent) {
		const t = e.target as HTMLElement | null;
		if (t?.closest('input, textarea, [contenteditable]')) return;
		if (e.key === 'ArrowLeft') go(-1);
		if (e.key === 'ArrowRight') go(1);
	}
</script>

<svelte:window {onkeydown} />

{#if dev}
	<div
		class="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-black px-4 py-2 text-sm text-white shadow-2xl ring-2 ring-fuchsia-500 md:bottom-6"
	>
		<button class="px-2 text-lg" onclick={() => go(-1)} aria-label="Previous variant">←</button>
		<span class="font-mono">{variants[index].key} ({variants[index].name})</span>
		<button class="px-2 text-lg" onclick={() => go(1)} aria-label="Next variant">→</button>
	</div>
{/if}
