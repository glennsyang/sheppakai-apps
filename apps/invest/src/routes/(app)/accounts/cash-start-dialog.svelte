<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import type { z } from 'zod';

	import type { Account } from '#lib/accounts.js';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { setCashStartSchema } from '#lib/formSchemas/index.js';

	// Sets or moves an Account's cash start (glossary **Cash start**): Cash is counted from this
	// date and opening amount. A new one starts today.
	interface Props {
		open: boolean;
		/** The Account whose cash start is being set; `null` until one is picked. */
		account: Account | null;
		/** `YYYY-MM-DD` in the app time zone, the date a new cash start defaults to. */
		today: string;
	}

	let { open = $bindable(), account, today }: Props = $props();

	const validators = zod4Client(setCashStartSchema);
	const blank: z.infer<typeof setCashStartSchema> = { id: '', date: '', amount: '' };

	const { form, errors, message, enhance, submitting } = superForm(defaults(blank, validators), {
		id: 'setCashStart',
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
			toast.error(`Failed to save cash start: ${result.error.message}`);
		}
	});

	// Seed the form each time the dialog opens on an Account.
	$effect(() => {
		if (open && account) {
			$form = {
				id: account.id,
				date: account.cashStart?.date ?? today,
				amount: account.cashStart?.amount ?? ''
			};
			$errors = {};
			$message = undefined;
		}
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Cash start · {account?.name ?? ''}</Dialog.Title>
			<Dialog.Description>
				Cash is counted from this date: the opening amount, plus deposits, sells and dividends,
				minus withdrawals and buys. Transactions before it never move cash.
			</Dialog.Description>
		</Dialog.Header>

		<form class="space-y-4" method="POST" action="?/setCashStart" use:enhance>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}

			<input type="hidden" name="id" value={$form.id} />

			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="cash-start-date">Date</Label>
					<Input
						id="cash-start-date"
						name="date"
						type="date"
						bind:value={$form.date}
						aria-invalid={$errors.date ? 'true' : undefined}
						required
					/>
					{#if $errors.date}<p class="text-destructive text-sm">{$errors.date}</p>{/if}
				</div>

				<div class="space-y-2">
					<Label for="cash-start-amount">Opening amount ({account?.baseCurrency ?? 'CAD'})</Label>
					<Input
						id="cash-start-amount"
						name="amount"
						inputmode="decimal"
						placeholder="e.g. 25.00"
						bind:value={$form.amount}
						aria-invalid={$errors.amount ? 'true' : undefined}
						required
					/>
					{#if $errors.amount}<p class="text-destructive text-sm">{$errors.amount}</p>{/if}
				</div>
			</div>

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
