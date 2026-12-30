<script lang="ts">
	let { title, description }: { title: string; description: string } = $props();
</script>

<div class="min-w-0 pt-2">
	<h2 class="text-base font-semibold tracking-tight">{title}</h2>
	<p class="text-muted-foreground mt-0.5 text-sm">{description}</p>
</div>
