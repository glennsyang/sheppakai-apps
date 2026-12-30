<script lang="ts">
	import { banUserSchema } from '@sheppakai/shared/admin-user-schemas';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import DialogButtons from './ui/DialogButtons.svelte';
	import Field from './ui/Field.svelte';
	import Input from './ui/Input.svelte';
	import { userFormOptions } from './user-form-options';

	let { userId, onclose }: { userId: string; onclose: () => void } = $props();

	const validators = zod4Client(banUserSchema);

	// svelte-ignore state_referenced_locally
	const { form, errors, enhance, submitting } = superForm(
		defaults({ userId, banReason: '' }, validators),
		{
			id: `banUser-${userId}`,
			validators,
			...userFormOptions('Failed to ban user. Please try again.', onclose)
		}
	);
</script>

<form method="POST" action="?/banUser" novalidate use:enhance>
	<input type="hidden" name="userId" value={$form.userId} />
	<Field id="ban-reason" label="Reason (optional)" errors={$errors.banReason}>
		{#snippet children(attributes)}
			<Input {...attributes} name="banReason" autocomplete="off" bind:value={$form.banReason} />
		{/snippet}
	</Field>
	<DialogButtons
		label="Ban"
		busyLabel="Banning…"
		submitting={$submitting}
		destructive
		oncancel={onclose}
	/>
</form>
