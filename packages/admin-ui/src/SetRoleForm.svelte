<script lang="ts">
	import { setRoleSchema } from '@sheppakai/shared/admin-user-schemas';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import RoleSelect from './RoleSelect.svelte';
	import DialogButtons from './ui/DialogButtons.svelte';
	import Field from './ui/Field.svelte';
	import { userFormOptions } from './user-form-options';
	import type { AdminUser } from './users-load';

	let { user, onclose }: { user: AdminUser; onclose: () => void } = $props();

	const validators = zod4Client(setRoleSchema);

	// svelte-ignore state_referenced_locally
	const { form, errors, enhance, submitting } = superForm(
		defaults({ userId: user.id, role: user.role }, validators),
		{
			id: `setRole-${user.id}`,
			validators,
			...userFormOptions('Failed to change the role. Please try again.', onclose)
		}
	);
</script>

<form method="POST" action="?/setRole" novalidate use:enhance>
	<input type="hidden" name="userId" value={$form.userId} />
	<Field id="set-role" label="Role" errors={$errors.role}>
		{#snippet children({ id })}
			<RoleSelect {id} value={$form.role} onchange={(role) => ($form.role = role)} />
		{/snippet}
	</Field>
	<DialogButtons label="Set role" busyLabel="Saving…" submitting={$submitting} oncancel={onclose} />
</form>
