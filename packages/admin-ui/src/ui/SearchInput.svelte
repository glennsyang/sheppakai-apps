<script lang="ts">
	import SearchIcon from '@lucide/svelte/icons/search';

	interface Props {
		placeholder: string;
		value: string;
		onsearch: (value: string) => void;
	}

	let { placeholder, value, onsearch }: Props = $props();
</script>

<div class="relative max-w-sm">
	<SearchIcon
		class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
		aria-hidden="true"
	/>
	<input
		type="search"
		{placeholder}
		aria-label={placeholder.replace('…', '')}
		{value}
		oninput={(event) => onsearch(event.currentTarget.value)}
		class="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 flex h-11 w-full min-w-0 rounded-md border py-1 pr-3 pl-9 text-base transition-[color,box-shadow] outline-none focus-visible:ring-[3px] md:h-9 md:text-sm"
	/>
</div>
