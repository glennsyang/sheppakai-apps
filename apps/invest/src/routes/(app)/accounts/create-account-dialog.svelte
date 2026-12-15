<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { toast } from 'svelte-sonner';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import type { z } from 'zod';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import type { createAccountSchema } from '#lib/formSchemas/index.js';

	import AccountFields from './account-fields.svelte';

	let { data }: { data: SuperValidated<z.infer<typeof createAccountSchema>> } = $props();

	let open = $state(false);

	// svelte-ignore state_referenced_locally
	const { form, errors, message, enhance, submitting, reset } = superForm(data, {
		id: 'createAccount',
		resetForm: true,
		onUpdate: ({ form }) => {
			// Read form.message, not $message: the store is only repopulated after onUpdate.
			if (form.message?.type !== 'success') return;
			toast.success(form.message.text);
			open = false;
		},
		onError: ({ result }) => {
			toast.error(`Failed to add account: ${result.error.message}`);
		}
	});

	$effect(() => {
		if (!open) reset();
	});
</script>

<Button onclick={() => (open = true)}>
	<PlusIcon class="size-4" />
	Add account
</Button>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Add account</Dialog.Title>
			<Dialog.Description>
				Holdings are always valued in CAD; cash is counted in the base currency.
			</Dialog.Description>
		</Dialog.Header>

		<form class="space-y-4" method="POST" action="?/createAccount" use:enhance>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}

			<AccountFields
				idPrefix="create-account"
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
					{$submitting ? 'Adding...' : 'Add account'}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
