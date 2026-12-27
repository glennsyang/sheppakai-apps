<script lang="ts">
	import ArrowUpDownIcon from '@lucide/svelte/icons/arrow-up-down';
	let {
		columnName,
		onclick
	}: {
		columnName: string;
		onclick?: (event: MouseEvent) => void;
	} = $props();
</script>

<button
	type="button"
	class="inline-flex items-center gap-1.5 font-medium transition-colors hover:underline"
	{onclick}
>
	{columnName}
	<ArrowUpDownIcon size={14} />
</button>
