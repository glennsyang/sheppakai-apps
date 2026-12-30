<script lang="ts">
	import { cn } from '@sheppakai/shared/cn';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	interface Props extends HTMLButtonAttributes {
		variant?: 'ghost' | 'primary' | 'outline' | 'destructive';
		size?: 'default' | 'sm' | 'icon';
	}

	let {
		variant = 'ghost',
		size = 'default',
		class: className,
		children,
		...restProps
	}: Props = $props();

	const VARIANTS = {
		ghost: 'hover:bg-accent hover:text-accent-foreground',
		primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
		outline:
			'border-input bg-background hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:hover:bg-input/50 border',
		destructive:
			'bg-destructive hover:bg-destructive/90 dark:bg-destructive/60 dark:hover:bg-destructive/70 text-white'
	};

	const SIZES = {
		default: 'h-11 gap-2 px-4 md:h-9',
		sm: 'h-8 gap-1.5 px-2.5',
		icon: 'size-11 md:size-8'
	};
</script>

<button
	type="button"
	class={cn(
		'focus-visible:ring-ring/50 inline-flex shrink-0 items-center justify-center rounded-md text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
		VARIANTS[variant],
		SIZES[size],
		className
	)}
	{...restProps}
>
	{@render children?.()}
</button>
