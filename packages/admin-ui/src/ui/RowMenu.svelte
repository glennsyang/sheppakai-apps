<script lang="ts">
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import { DropdownMenu } from 'bits-ui';

	import Button from './Button.svelte';

	interface Item {
		label: string;
		onselect: () => void;
		/** Turns the item off and says why under its label. */
		disabledReason?: string;
		/** Set apart at the end of the menu. */
		destructive?: boolean;
	}

	let { label, items }: { label: string; items: Item[] } = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} size="icon" aria-label={label}>
				<EllipsisIcon />
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Portal>
		<DropdownMenu.Content
			align="end"
			sideOffset={4}
			class="bg-popover text-popover-foreground data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 border-border z-50 min-w-44 rounded-md border p-1 shadow-md outline-none"
		>
			{#each items as item (item.label)}
				{#if item.destructive}
					<DropdownMenu.Separator class="bg-border -mx-1 my-1 h-px" />
				{/if}
				<DropdownMenu.Item
					disabled={Boolean(item.disabledReason)}
					onSelect={item.onselect}
					class={[
						'flex min-h-11 cursor-default flex-col justify-center rounded-sm px-2 py-1.5 text-sm outline-hidden select-none md:min-h-8',
						item.destructive
							? 'text-destructive focus:bg-destructive/10'
							: 'focus:bg-accent focus:text-accent-foreground'
					]}
				>
					{#if item.disabledReason}
						<span class="opacity-50">{item.label}</span>
						<span class="text-muted-foreground text-xs">{item.disabledReason}</span>
					{:else}
						{item.label}
					{/if}
				</DropdownMenu.Item>
			{/each}
		</DropdownMenu.Content>
	</DropdownMenu.Portal>
</DropdownMenu.Root>
