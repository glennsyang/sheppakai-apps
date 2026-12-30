<script lang="ts">
	import Button from './Button.svelte';

	interface Props {
		label: string;
		busyLabel: string;
		submitting: boolean;
		destructive?: boolean;
		oncancel: () => void;
	}

	let { label, busyLabel, submitting, destructive = false, oncancel }: Props = $props();
</script>

<div class="flex justify-end gap-2 pt-4">
	<Button variant="outline" onclick={oncancel}>Cancel</Button>
	<Button
		type="submit"
		variant={destructive ? 'destructive' : 'primary'}
		disabled={submitting}
		aria-busy={submitting}
	>
		{submitting ? busyLabel : label}
	</Button>
</div>
