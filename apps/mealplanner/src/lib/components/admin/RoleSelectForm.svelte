<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import { NativeSelect } from '#lib/components/ui/native-select/index.js';
	import { setRoleSchema, USER_ROLES, type UserRole } from '#lib/schemas/admin.js';

	import type { AdminUser } from './types';

	// Render inside `{#key user.id}`: the data table keys rows by index, so a sort would hand this
	// instance a different user.
	let { user, disabled = false }: { user: AdminUser; disabled?: boolean } = $props();

	// An ADMIN_USER_IDS admin is an admin whatever `role` says; lock the select so an unchanged save
	// can't look like a demotion.
	const savedRole = $derived((user.envAdmin ? 'admin' : (user.role ?? 'user')) as UserRole);

	// svelte-ignore state_referenced_locally — superForm is intentionally initialized once from props
	const initial = {
		userId: user.id,
		role: (user.envAdmin ? 'admin' : (user.role ?? 'user')) as UserRole
	};

	const { form, enhance, submitting, submit } = superForm(
		defaults(initial, zod4Client(setRoleSchema)),
		{
			id: `set-role-${initial.userId}`,
			validators: zod4Client(setRoleSchema),
			// A reset would flash back to the initial role.
			resetForm: false,
			onUpdate({ form: result }) {
				// `$message` is still cleared at this point; read result.message.
				if (result.message) toast[result.message.type](result.message.text);
				else if (!result.valid) toast.error('Failed to change role');
			},
			onUpdated({ form: result }) {
				if (!result.valid || result.message?.type === 'error') revert();
			},
			onError({ result }) {
				toast.error(`Failed to change role: ${result.error.message}`);
				revert();
			}
		}
	);

	function revert() {
		$form.role = savedRole;
	}

	// Tracks only `savedRole`: tracking the store too would undo a pick before it posts.
	$effect(() => {
		const role = savedRole;
		untrack(() => ($form.role = role));
	});
</script>

<form method="POST" action="?/setRole" use:enhance>
	<input type="hidden" name="userId" value={$form.userId} />
	<NativeSelect
		name="role"
		class="w-24"
		size="sm"
		value={$form.role}
		disabled={disabled || user.envAdmin || $submitting}
		title={user.envAdmin ? 'Admin via ADMIN_USER_IDS' : undefined}
		onchange={(e) => {
			$form.role = e.currentTarget.value as UserRole;
			submit();
		}}
		aria-label="Change role for {user.email}"
	>
		{#each USER_ROLES as role (role)}
			<option value={role}>{role}</option>
		{/each}
	</NativeSelect>
</form>
