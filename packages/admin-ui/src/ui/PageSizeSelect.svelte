<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { Select } from 'bits-ui';

	interface Props {
		sizes: number[];
		value: number;
		onchange: (size: number) => void;
	}

	let { sizes, value, onchange }: Props = $props();
</script>

<Select.Root type="single" bind:value={() => `${value}`, (next) => onchange(Number(next))}>
	<Select.Trigger
		aria-label="Rows per page"
		class="border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 flex h-8 w-18 items-center justify-between gap-2 rounded-md border bg-transparent px-3 text-sm tabular-nums transition-[color,box-shadow] outline-none select-none focus-visible:ring-[3px]"
	>
		{value}
		<ChevronDownIcon class="size-4 shrink-0 opacity-50" />
	</Select.Trigger>
	<Select.Portal>
		<Select.Content
			side="top"
			sideOffset={4}
			class="bg-popover text-popover-foreground data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 border-border z-50 min-w-(--bits-select-anchor-width) rounded-md border p-1 shadow-md"
		>
			{#each sizes as size (size)}
				<Select.Item
					value={`${size}`}
					label={`${size}`}
					class="data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground relative flex w-full cursor-default items-center rounded-sm py-1.5 pr-8 pl-2 text-sm tabular-nums outline-hidden select-none"
				>
					{#snippet children({ selected })}
						{size}
						{#if selected}
							<CheckIcon class="absolute right-2 size-4" />
						{/if}
					{/snippet}
				</Select.Item>
			{/each}
		</Select.Content>
	</Select.Portal>
</Select.Root>
