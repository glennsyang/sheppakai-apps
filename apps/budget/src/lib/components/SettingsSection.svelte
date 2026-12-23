<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		id: string;
		title: string;
		description?: string;
		action?: Snippet;
		children?: Snippet;
	}

	let { id, title, description, action, children }: Props = $props();
</script>

<section
	aria-labelledby={id}
	class="bg-card flex flex-col gap-4 rounded-xl border p-4 shadow-sm sm:p-6"
>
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
