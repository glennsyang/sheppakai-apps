<script lang="ts">
	import { createUserSchema } from '@sheppakai/shared/admin-user-schemas';
	import { toast } from 'svelte-sonner';
	import { defaults, superForm, type Infer } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import RoleSelect from './RoleSelect.svelte';
	import DialogButtons from './ui/DialogButtons.svelte';
	import Field from './ui/Field.svelte';
	import Input from './ui/Input.svelte';
	import { whileMounted } from './while-mounted';

	type CreateUserInput = Infer<typeof createUserSchema>;

	interface Props {
		/** Gets the command to run when the new user's email isn't allowed to sign in yet. */
		oncreated: (allowlistCommand: string | null) => void;
		oncancel: () => void;
	}

	let { oncreated, oncancel }: Props = $props();

	const created = whileMounted((command: string | null) => oncreated(command));

	const validators = zod4Client(createUserSchema);
	const empty: CreateUserInput = { name: '', email: '', role: 'user' };

	const { form, errors, enhance, submitting } = superForm(defaults(empty, validators), {
		id: 'createUser',
		validators,
		onUpdate: ({ form, result }) => {
			// `$message` is still cleared at this point; read form.message.
			if (form.message?.type === 'success') toast.success(form.message.text);
			else if (form.message) toast.error(form.message.text);

			// The account can exist even when the message is an error: the welcome email may have failed.
			if (result.type === 'success') {
				const data = result.data as { allowlistCommand?: string } | undefined;
				created(data?.allowlistCommand ?? null);
			}
		},
		onError: () => {
			toast.error('Failed to create user. Please try again.');
		}
	});
</script>

<form method="POST" action="?/createUser" use:enhance class="flex flex-col gap-4">
	<Field id="create-user-name" label="Name" errors={$errors.name}>
		{#snippet children(attributes)}
			<Input {...attributes} name="name" autocomplete="off" bind:value={$form.name} />
		{/snippet}
	</Field>
	<Field id="create-user-email" label="Email" errors={$errors.email}>
		{#snippet children(attributes)}
			<Input
				{...attributes}
				name="email"
				type="email"
				autocomplete="off"
				bind:value={$form.email}
			/>
		{/snippet}
	</Field>
	<Field id="create-user-role" label="Role" errors={$errors.role}>
		{#snippet children({ id })}
			<RoleSelect {id} value={$form.role} onchange={(role) => ($form.role = role)} />
		{/snippet}
	</Field>
	<DialogButtons label="Create user" busyLabel="Creating…" submitting={$submitting} {oncancel} />
</form>
