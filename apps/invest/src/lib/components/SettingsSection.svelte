<script lang="ts">
	import type { Snippet } from 'svelte';

	// One ruled settings group: title, optional muted line, one action at the right.
	interface Props {
		/** Heading id, so the section is labelled by its title. */
		id: string;
		title: string;
		description?: string;
		/** Right-aligned control beside the title, such as an Edit button. */
		action?: Snippet;
		children?: Snippet;
	}

	let { id, title, description, action, children }: Props = $props();
</script>

<section aria-labelledby={id} class="border-border flex flex-col gap-4 border-t pt-5">
	<div class="flex items-start justify-between gap-4">
		<div class="min-w-0">
			<h2 {id} class="text-base font-semibold tracking-tight">{title}</h2>
			{#if description}
				<p class="text-muted-foreground mt-1 text-sm">{description}</p>
			{/if}
		</div>
		{#if action}
			<div class="shrink-0">{@render action()}</div>
		{/if}
	</div>
	{@render children?.()}
</section>
