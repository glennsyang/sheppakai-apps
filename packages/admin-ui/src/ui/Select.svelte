<script lang="ts" generics="Value extends string">
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { cn } from '@sheppakai/shared/cn';
	import { Select } from 'bits-ui';

	interface Props {
		options: { value: Value; label: string }[];
		value: Value;
		onchange: (value: Value) => void;
		id?: string;
		/** Adds a hidden input, so the value is posted with the form. */
		name?: string;
		'aria-label'?: string;
		side?: 'top' | 'bottom';
		class?: string;
	}

	let {
		options,
		value,
		onchange,
		id,
		name,
		'aria-label': ariaLabel,
		side = 'bottom',
		class: className
	}: Props = $props();
</script>

<Select.Root type="single" {name} bind:value={() => value, (next) => onchange(next as Value)}>
	<Select.Trigger
		{id}
		aria-label={ariaLabel}
		class={cn(
			'border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 flex h-11 w-full items-center justify-between gap-2 rounded-md border bg-transparent px-3 text-sm tabular-nums transition-[color,box-shadow] outline-none select-none focus-visible:ring-[3px] md:h-9',
			className
		)}
	>
		{options.find((option) => option.value === value)?.label}
		<ChevronDownIcon class="size-4 shrink-0 opacity-50" />
	</Select.Trigger>
	<Select.Portal>
		<Select.Content
			{side}
			sideOffset={4}
			class="bg-popover text-popover-foreground data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 border-border z-50 min-w-(--bits-select-anchor-width) rounded-md border p-1 shadow-md"
		>
			{#each options as option (option.value)}
				<Select.Item
					value={option.value}
					label={option.label}
					class="data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground relative flex w-full cursor-default items-center rounded-sm py-1.5 pr-8 pl-2 text-sm tabular-nums outline-hidden select-none"
				>
					{#snippet children({ selected })}
						{option.label}
						{#if selected}
							<CheckIcon class="absolute right-2 size-4" />
						{/if}
					{/snippet}
				</Select.Item>
			{/each}
		</Select.Content>
	</Select.Portal>
</Select.Root>
