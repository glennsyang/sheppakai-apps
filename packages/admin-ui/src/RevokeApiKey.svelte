<script lang="ts">
	import Trash2Icon from '@lucide/svelte/icons/trash-2';

	import ConfirmForm from './ConfirmForm.svelte';
	import Button from './ui/Button.svelte';
	import Dialog from './ui/Dialog.svelte';

	let { id, name }: { id: string; name: string } = $props();

	let open = $state(false);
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
	<ConfirmForm
		action="?/revokeApiKey"
		field={{ name: 'id', value: id }}
		label="Revoke"
		busyLabel="Revoking…"
		destructive
		fallbacks={{ success: 'API key revoked.', error: 'Failed to revoke API key.' }}
		onclose={() => (open = false)}
	/>
</Dialog>
