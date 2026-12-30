<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import { Checkbox } from 'bits-ui';

	interface Props {
		checked: boolean;
		onchange: (checked: boolean) => void;
	}

	let { checked, onchange }: Props = $props();
</script>

<Checkbox.Root
	bind:checked={() => checked, onchange}
	class="border-input focus-visible:border-ring focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground dark:bg-input/30 dark:data-[state=checked]:bg-primary flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-shadow outline-none focus-visible:ring-[3px]"
>
	{#snippet children({ checked })}
		{#if checked}
			<CheckIcon class="size-3.5" />
		{/if}
	{/snippet}
</Checkbox.Root>
