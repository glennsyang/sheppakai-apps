<script lang="ts">
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { toggleMode } from 'mode-watcher';

	import { Button } from '#lib/components/ui/button/index.js';

	// On the rail-green band, pass the band's colours in `class`.
	let { class: className = 'text-muted-foreground' }: { class?: string } = $props();
</script>

<Button
	onclick={toggleMode}
	variant="ghost"
	size="icon"
	class={['h-11 w-11 md:h-8 md:w-8', className]}
>
	<SunIcon
		class="h-[1.1rem] w-[1.1rem] scale-100 rotate-0 transition-all! dark:scale-0 dark:-rotate-90"
	/>
	<MoonIcon
		class="absolute h-[1.1rem] w-[1.1rem] scale-0 rotate-90 transition-all! dark:scale-100 dark:rotate-0"
	/>
	<span class="sr-only">Toggle theme</span>
</Button>
