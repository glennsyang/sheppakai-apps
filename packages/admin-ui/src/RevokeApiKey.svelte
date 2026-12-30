<script lang="ts">
	import { enhance } from '$app/forms';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { toast } from 'svelte-sonner';

	import Button from './ui/Button.svelte';
	import Dialog from './ui/Dialog.svelte';

	let { id, name }: { id: string; name: string } = $props();

	let open = $state(false);
	let submitting = $state(false);
</script>

<Button
	size="sm"
	class="text-destructive hover:text-destructive h-11 md:h-8"
	aria-label={`Revoke ${name}`}
	onclick={() => (open = true)}
>
	<Trash2Icon />
	Revoke
</Button>

<Dialog
	bind:open
	title="Revoke API key"
	description={`Are you sure you want to revoke "${name}"? Any tool using this key will immediately lose access, and this cannot be undone.`}
>
	<form
		method="POST"
		action="?/revokeApiKey"
		{@attach enhance(() => {
			submitting = true;

			return async ({ result, update }) => {
				const message = actionMessage(result, {
					success: 'API key revoked.',
					error: 'Failed to revoke API key.'
				});
				if (message.type === 'success') {
					// Closed before the update removes this row, so the dialog can release the page scroll.
					open = false;
					toast.success(message.text);
				} else {
					toast.error(message.text);
				}
				await update();
				submitting = false;
			};
		})}
	>
		<input type="hidden" name="id" value={id} />
		<div class="flex justify-end gap-2 pt-4">
			<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
			<Button type="submit" variant="destructive" disabled={submitting}>
				{submitting ? 'Revoking…' : 'Revoke'}
			</Button>
		</div>
	</form>
</Dialog>
