<script lang="ts">
	import { cn } from '@sheppakai/shared/cn';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	let {
		size,
		class: className,
		children,
		...restProps
	}: HTMLButtonAttributes & { size: 'sm' | 'icon' } = $props();
</script>

<button
	type="button"
	class={cn(
		'hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring/50 inline-flex shrink-0 items-center justify-center rounded-md text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
		size === 'icon' ? 'size-11 md:size-8' : 'h-8 gap-1.5 px-2.5',
		className
	)}
	{...restProps}
>
	{@render children?.()}
</button>
