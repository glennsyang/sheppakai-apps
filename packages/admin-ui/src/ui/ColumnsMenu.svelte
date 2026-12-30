<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import Settings2Icon from '@lucide/svelte/icons/settings-2';
	import { DropdownMenu } from 'bits-ui';

	import Button from './Button.svelte';

	interface Props {
		columns: { id: string; label: string; visible: boolean }[];
		ontoggle: (id: string, visible: boolean) => void;
	}

	let { columns, ontoggle }: Props = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} size="sm" class="text-muted-foreground hidden md:inline-flex">
				<Settings2Icon />
				Columns
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Portal>
		<DropdownMenu.Content
			align="end"
			sideOffset={4}
			class="bg-popover text-popover-foreground data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 border-border z-50 min-w-32 rounded-md border p-1 shadow-md outline-none"
		>
			{#each columns as column (column.id)}
				<DropdownMenu.CheckboxItem
					bind:checked={() => column.visible, (visible) => ontoggle(column.id, visible)}
					class="focus:bg-accent focus:text-accent-foreground relative flex cursor-default items-center rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden select-none"
				>
					{#snippet children({ checked })}
						{#if checked}
							<CheckIcon class="absolute left-2 size-4" />
						{/if}
						{column.label}
					{/snippet}
				</DropdownMenu.CheckboxItem>
			{/each}
		</DropdownMenu.Content>
	</DropdownMenu.Portal>
</DropdownMenu.Root>
