<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';

	interface Props {
		message: string;
	}

	let { message }: Props = $props();
</script>

<div
	role="alert"
	class="bg-destructive/6 border-destructive/40 flex items-start gap-3 rounded-sm border p-4 text-sm"
>
	<CircleAlertIcon class="text-destructive mt-0.5 size-4 shrink-0" aria-hidden="true" />
	<p>{message}</p>
</div>
