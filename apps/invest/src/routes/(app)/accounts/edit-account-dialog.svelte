<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import type { z } from 'zod';

	import type { Account } from '#lib/accounts.js';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { updateAccountSchema } from '#lib/formSchemas/index.js';

	import AccountFields from './account-fields.svelte';

	interface Props {
		open: boolean;
		/** The Account being edited; `null` until one is picked. */
		account: Account | null;
	}

	let { open = $bindable(), account }: Props = $props();

	const validators = zod4Client(updateAccountSchema);
	const blank: z.infer<typeof updateAccountSchema> = {
		id: '',
		name: '',
		type: 'tfsa',
		baseCurrency: 'CAD'
	};

	const { form, errors, message, enhance, submitting } = superForm(defaults(blank, validators), {
		id: 'updateAccount',
		validators,
		// An edit form: keep what was typed if the server refuses it.
		resetForm: false,
		onUpdate: ({ form }) => {
			// Read form.message, not $message: the store is only repopulated after onUpdate.
			if (form.message?.type !== 'success') return;
			toast.success(form.message.text);
			open = false;
		},
		onError: ({ result }) => {
			toast.error(`Failed to save account: ${result.error.message}`);
		}
	});

	// Seed the form each time the dialog opens on an Account.
	$effect(() => {
		if (open && account) {
			$form = {
				id: account.id,
				name: account.name,
				type: account.type,
				baseCurrency: account.baseCurrency
			};
			$errors = {};
			$message = undefined;
		}
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Edit account</Dialog.Title>
			<Dialog.Description>
				Holdings are always valued in CAD; cash is counted in the base currency.
			</Dialog.Description>
		</Dialog.Header>

		<form class="space-y-4" method="POST" action="?/updateAccount" use:enhance>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}

			<input type="hidden" name="id" value={$form.id} />

			<AccountFields
				idPrefix="edit-account"
				bind:name={$form.name}
				bind:type={$form.type}
				bind:baseCurrency={$form.baseCurrency}
				errors={$errors}
			/>

			<Dialog.Footer>
				<Dialog.Close>
					{#snippet child({ props }: { props: Record<string, unknown> })}
						<Button {...props} variant="outline">Cancel</Button>
					{/snippet}
				</Dialog.Close>
				<Button type="submit" disabled={$submitting}>
					{$submitting ? 'Saving...' : 'Save'}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
