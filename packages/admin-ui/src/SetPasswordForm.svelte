<script lang="ts">
	import { setPasswordSchema } from '@sheppakai/shared/admin-user-schemas';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import DialogButtons from './ui/DialogButtons.svelte';
	import Field from './ui/Field.svelte';
	import Input from './ui/Input.svelte';
	import { userFormOptions } from './user-form-options';

	let { userId, onclose }: { userId: string; onclose: () => void } = $props();

	const validators = zod4Client(setPasswordSchema);

	// svelte-ignore state_referenced_locally
	const { form, errors, enhance, submitting } = superForm(
		defaults({ userId, newPassword: '' }, validators),
		{
			id: `setPassword-${userId}`,
			validators,
			...userFormOptions('Failed to set the password. Please try again.', onclose)
		}
	);
</script>

<form method="POST" action="?/setPassword" novalidate use:enhance>
	<input type="hidden" name="userId" value={$form.userId} />
	<Field id="set-password" label="New password" errors={$errors.newPassword}>
		{#snippet children(attributes)}
			<Input
				{...attributes}
				name="newPassword"
				type="password"
				autocomplete="new-password"
				placeholder="At least 12 characters"
				bind:value={$form.newPassword}
			/>
		{/snippet}
	</Field>
	<DialogButtons
		label="Set password"
		busyLabel="Saving…"
		submitting={$submitting}
		oncancel={onclose}
	/>
</form>
