<script lang="ts">
	import { enhance } from '$app/forms';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { toast } from 'svelte-sonner';

	import DialogButtons from './ui/DialogButtons.svelte';
	import { whileMounted } from './while-mounted';

	interface Props {
		action: string;
		/** The hidden field that says what to act on. */
		field: { name: string; value: string };
		label: string;
		busyLabel: string;
		destructive?: boolean;
		/** Shown when the action answers without a message of its own. */
		fallbacks: { success: string; error: string };
		onclose: () => void;
	}

	let { action, field, label, busyLabel, destructive, fallbacks, onclose }: Props = $props();

	const closeDialog = whileMounted(() => onclose());

	let submitting = $state(false);
</script>

<form
	method="POST"
	{action}
	{@attach enhance(() => {
		submitting = true;

		return async ({ result, update }) => {
			const message = actionMessage(result, fallbacks);
			if (message.type === 'success') {
				// Closed before the update can remove this row, so the dialog can release the page scroll.
				closeDialog();
				toast.success(message.text);
			} else {
				toast.error(message.text);
			}
			await update();
			submitting = false;
		};
	})}
>
	<input type="hidden" name={field.name} value={field.value} />
	<DialogButtons {label} {busyLabel} {submitting} {destructive} oncancel={onclose} />
</form>
