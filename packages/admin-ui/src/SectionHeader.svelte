<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, description, actions }: { title: string; description: string; actions?: Snippet } =
		$props();
</script>

<div class="flex flex-wrap items-end justify-between gap-3 pt-2">
	<div class="min-w-0">
		<h2 class="text-base font-semibold tracking-tight">{title}</h2>
		<p class="text-muted-foreground mt-0.5 text-sm">{description}</p>
	</div>
	{@render actions?.()}
</div>
