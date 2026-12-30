<script lang="ts">
	let { statusCode }: { statusCode: number } = $props();
</script>

<span
	class={[
		'inline-flex h-5 items-center rounded-md px-1.5 text-xs font-medium whitespace-nowrap tabular-nums',
		statusCode >= 400
			? 'bg-destructive/12 text-destructive'
			: 'text-muted-foreground border-border border'
	]}
>
	{statusCode}
</span>
