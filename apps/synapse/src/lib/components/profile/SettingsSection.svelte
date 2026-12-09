<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** Heading id, so the section is labelled by its title. */
		id: string;
		title: string;
		/** Pen colour token name (`--color-<pen>`) for the heading square. */
		pen?: string;
		description?: string;
		/** Right-aligned control on the heading line, such as an Edit button. */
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
