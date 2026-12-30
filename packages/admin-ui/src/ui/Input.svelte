<script lang="ts">
	import { cn } from '@sheppakai/shared/cn';
	import type { HTMLInputAttributes } from 'svelte/elements';

	let { value = $bindable(), class: className, ...restProps }: HTMLInputAttributes = $props();
</script>

<input
	bind:value
	class={cn(
		'border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:bg-input/30 flex h-11 w-full min-w-0 rounded-md border px-3 py-1 text-base transition-[color,box-shadow] outline-none focus-visible:ring-[3px] md:h-9 md:text-sm',
		className
	)}
	{...restProps}
/>
