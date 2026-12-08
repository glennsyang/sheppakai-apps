<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		subtitle?: string;
		/** Period picker and the page's one primary action, right-aligned from `lg`. */
		actions?: Snippet;
		children: Snippet;
		class?: string;
	}

	let { title, subtitle, actions, children, class: className }: Props = $props();
</script>

<div class={['flex w-full flex-col gap-6 pt-6 pb-4 sm:pt-9', className]}>
	<header
		class="border-rule flex flex-col gap-4 border-b-2 pb-4 lg:flex-row lg:items-end lg:justify-between"
	>
		<div class="min-w-0">
			<h1
				class="text-[1.875rem] leading-none font-bold tracking-[-0.01em] [font-stretch:80%] sm:text-[2.25rem]"
			>
				{title}
			</h1>
			{#if subtitle}
				<p class="text-muted-foreground mt-2 max-w-[65ch] text-sm">{subtitle}</p>
			{/if}
		</div>
		{#if actions}
			<div class="flex flex-wrap items-center gap-2">
				{@render actions()}
			</div>
		{/if}
	</header>
	{@render children()}
</div>
