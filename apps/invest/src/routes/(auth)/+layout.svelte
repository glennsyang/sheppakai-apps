<script lang="ts">
	import BrandMark from '#lib/components/BrandMark.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';

	let { children } = $props();
</script>

<div class="flex min-h-dvh flex-col">
	<header
		class="bg-band text-band-foreground flex h-14 items-center justify-between px-4 pt-[env(safe-area-inset-top)] sm:px-6"
	>
		<BrandMark />
		<ThemeToggle class="text-band-muted hover:text-band-foreground hover:bg-band-accent" />
	</header>
	<main
		class="auth-sheet flex flex-1 flex-col items-center px-4 pt-[8vh] pb-12 sm:justify-center sm:pt-0"
	>
		<div class="w-full max-w-sm">
			{@render children()}
		</div>
	</main>
</div>
