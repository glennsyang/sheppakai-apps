<script lang="ts">
	let { label, negative = false }: { label: string; negative?: boolean } = $props();
</script>

<span
	class={[
		'inline-flex h-5 items-center rounded-md px-1.5 text-xs font-medium whitespace-nowrap tabular-nums',
		negative ? 'bg-destructive/12 text-destructive' : 'text-muted-foreground border-border border'
	]}
>
	{label}
</span>
