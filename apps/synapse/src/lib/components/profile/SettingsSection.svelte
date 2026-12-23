<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		id: string;
		title: string;
		pen?: string;
		description?: string;
		action?: Snippet;
		children: Snippet;
	}

	let { id, title, pen = 'teal', description, action, children }: Props = $props();
</script>

<section aria-labelledby={id} style="--pen: oklch(var(--color-{pen}))">
	<div class="border-rule flex min-h-9 items-center gap-3 border-b pb-1.5">
		<span class="size-2.5 shrink-0 rounded-[1px] bg-(--pen)" aria-hidden="true"></span>
		<h3 {id} class="text-lg font-black tracking-tight">{title}</h3>
		{#if action}
			<div class="ml-auto">{@render action()}</div>
		{/if}
	</div>
	{#if description}
		<p class="text-muted-foreground mt-2 max-w-prose text-sm">{description}</p>
	{/if}
	<div class="mt-3">{@render children()}</div>
</section>
