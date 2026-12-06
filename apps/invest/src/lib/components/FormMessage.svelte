<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';

	interface Props {
		type: 'success' | 'warning' | 'error';
		text: string;
	}

	let { type, text }: Props = $props();
</script>

<div
	role={type === 'success' ? 'status' : 'alert'}
	class="bg-muted/60 flex items-start gap-2.5 rounded-[10px] px-3 py-2.5 text-sm"
>
	{#if type === 'success'}
		<CircleCheckIcon class="text-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
	{:else if type === 'warning'}
		<TriangleAlertIcon
			class="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
			aria-hidden="true"
		/>
	{:else}
		<CircleAlertIcon class="text-destructive mt-0.5 size-4 shrink-0" aria-hidden="true" />
	{/if}
	<p>{text}</p>
</div>
