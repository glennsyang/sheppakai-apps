<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import type { z } from 'zod';

	import type { BaseCurrency } from '#lib/accounts.js';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { createCashTransactionSchema } from '#lib/formSchemas/index.js';
	import {
		CASH_TRANSACTION_ACTIONS,
		type CashTransactionType,
		TRANSACTION_NOTE_MAX,
		TRANSACTION_TYPE_LABELS
	} from '#lib/transactions.js';

	// Add cash (Deposit), Remove cash (Withdrawal) or Set cash to (Cash correction) on one Account,
	// or edit one. The Accounts page adds them (`?/createCashTransaction`); the Transactions page
	// edits them (`?/updateCashTransaction`). A Cash correction is edited by the Cash it set: the
	// server records the difference from the Cash just before it.

	type FormValues = z.infer<typeof createCashTransactionSchema>;

	interface Props {
		open: boolean;
		/** The Account the cash moves in or out of; `null` until one is picked. */
		account: { id: string; name: string; baseCurrency: BaseCurrency } | null;
		type: CashTransactionType;
		/**
		 * The Cash transaction being edited, or `null` to add one. A Cash correction's `amount` is
		 * the Cash it set, not the difference stored.
		 */
		transaction: { id: string; date: string; amount: string; note: string | null } | null;
		/** `YYYY-MM-DD`, the date a new one defaults to (today in the app time zone). */
		defaultDate: string;
	}

	let { open = $bindable(), account, type, transaction, defaultDate }: Props = $props();

	const validators = zod4Client(createCashTransactionSchema);
	const empty: FormValues = { type: 'deposit', date: '', accountId: '', amount: '', note: '' };

	const { form, errors, message, enhance, submitting } = superForm(defaults(empty, validators), {
		id: 'cashTransaction',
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
			toast.error(`Failed to save: ${result.error.message}`);
		}
	});

	// Seed the form each time the dialog opens, and only then.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			$form = {
				type,
				date: transaction?.date ?? defaultDate,
				accountId: account?.id ?? '',
				amount: transaction?.amount ?? '',
				note: transaction?.note ?? ''
			};
			$errors = {};
			$message = undefined;
		});
	});

	const DESCRIPTIONS: Record<CashTransactionType, string> = {
		deposit: 'Money moved in from outside the portfolio, such as from your bank account.',
		withdrawal: 'Money moved out of the portfolio, such as to your bank account.',
		cash_correction:
			"Set this account's Cash to what your broker shows. The difference from the Cash on this " +
			'date is recorded, so later transactions still move it.'
	};

	let title = $derived(
		transaction
			? `Edit ${TRANSACTION_TYPE_LABELS[type].toLowerCase()}`
			: CASH_TRANSACTION_ACTIONS[type]
	);
	let currency = $derived(account?.baseCurrency ?? 'CAD');
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{title} · {account?.name ?? ''}</Dialog.Title>
			<Dialog.Description>{DESCRIPTIONS[type]}</Dialog.Description>
		</Dialog.Header>

		<form
			class="space-y-4"
			method="POST"
			action={transaction ? '?/updateCashTransaction' : '?/createCashTransaction'}
			use:enhance
		>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}

			{#if transaction}
				<input type="hidden" name="id" value={transaction.id} />
			{/if}
			<input type="hidden" name="type" value={$form.type} />
			<input type="hidden" name="accountId" value={$form.accountId} />

			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="cash-transaction-date">Date</Label>
					<Input
						id="cash-transaction-date"
						name="date"
						type="date"
						bind:value={$form.date}
						aria-invalid={$errors.date ? 'true' : undefined}
						required
					/>
					{#if $errors.date}<p class="text-destructive text-sm">{$errors.date}</p>{/if}
				</div>

				<div class="space-y-2">
					<Label for="cash-transaction-amount">
						{type === 'cash_correction' ? 'Cash on this date' : 'Amount'} ({currency})
					</Label>
					<Input
						id="cash-transaction-amount"
						name="amount"
						inputmode="decimal"
						autocomplete="off"
						placeholder="e.g. 25.00"
						bind:value={$form.amount}
						aria-invalid={$errors.amount ? 'true' : undefined}
						required
					/>
					{#if $errors.amount}<p class="text-destructive text-sm">{$errors.amount}</p>{/if}
				</div>
			</div>

			<div class="space-y-2">
				<Label for="cash-transaction-note">Note, optional</Label>
				<Textarea
					id="cash-transaction-note"
					name="note"
					rows={2}
					maxlength={TRANSACTION_NOTE_MAX}
					bind:value={$form.note}
				/>
				{#if $errors.note}<p class="text-destructive text-sm">{$errors.note}</p>{/if}
			</div>

			{#if $errors.type}<p class="text-destructive text-sm">{$errors.type}</p>{/if}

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
