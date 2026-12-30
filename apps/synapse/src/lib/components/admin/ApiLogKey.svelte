<script lang="ts">
	let { name, id, exists }: { name: string | null; id: string; exists: boolean } = $props();
</script>

{#if exists}
	<span>{name || '(unnamed)'}</span>
{:else}
	<div>
		<span class="font-mono text-xs">{id}</span>
		<div class="text-muted-foreground text-sm">Key no longer exists</div>
	</div>
{/if}
