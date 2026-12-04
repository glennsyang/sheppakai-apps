<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { defaults, superForm, type SuperValidated } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import type { z } from 'zod';

	import type { Account } from '#lib/accounts.js';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import SecurityPicker from '#lib/components/SecurityPicker.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { createTransactionSchema, type searchSecuritiesSchema } from '#lib/formSchemas/index.js';
	import { fxRateOn, type StoredFxRate } from '#lib/fx.js';
	import type { Security } from '#lib/securities.js';
	import {
		TRADE_TYPES,
		type TradeType,
		TRANSACTION_NOTE_MAX,
		TRANSACTION_TYPE_LABELS,
		type TransactionValues
	} from '#lib/transactions.js';

	// One dialog for adding and editing a Buy or Sell, so the page holds a single security
	// picker. The picker's forms sit outside the transaction form (forms can't nest); picking a
	// Security selects it here.

	type FormValues = z.infer<typeof createTransactionSchema>;

	interface Props {
		open: boolean;
		/** The Buy or Sell being edited, or `null` to add one. */
		transaction: (TransactionValues & { id: string; type: TradeType }) | null;
		accounts: Account[];
		/** Stored USD/CAD, oldest first, for the FX rate pre-fill. */
		usdCadRates: StoredFxRate[];
		securities: Security[];
		searchForm: SuperValidated<z.infer<typeof searchSecuritiesSchema>>;
		callsLeft: number | null;
	}

	let {
		open = $bindable(),
		transaction,
		accounts,
		usdCadRates,
		securities,
		searchForm,
		callsLeft
	}: Props = $props();

	const validators = zod4Client(createTransactionSchema);

	function blank(): FormValues {
		return {
			type: 'buy',
			// Today in the viewer's time zone, as YYYY-MM-DD.
			date: new Date().toLocaleDateString('en-CA'),
			accountId: accounts[0]?.id ?? '',
			securityId: '',
			quantity: '',
			price: '',
			commission: '',
			fxRate: '',
			note: ''
		};
	}

	// Not seeded from page data: picking a Security reloads the page's data, which would
	// otherwise reset what has been typed so far.
	const { form, errors, message, enhance, submitting } = superForm(defaults(blank(), validators), {
		id: 'transaction',
		validators,
		resetForm: false,
		onUpdate: ({ form }) => {
			// Read form.message, not $message: the store is only repopulated after onUpdate.
			if (form.message?.type !== 'success') return;
			toast.success(form.message.text);
			open = false;
		},
		onError: ({ result }) => {
			toast.error(`Failed to save transaction: ${result.error.message}`);
		}
	});

	// Picked Securities not yet in `securities` (the page's data reloads just after a pick).
	let picked = $state<Security[]>([]);
	let choices = $derived([
		...securities,
		...picked.filter((p) => !securities.some((s) => s.id === p.id))
	]);
	let chosen = $derived(choices.find((s) => s.id === $form.securityId));
	let isCad = $derived(chosen?.currency === 'CAD');

	function chooseSecurity(id: string) {
		$form.securityId = id;
		const security = choices.find((s) => s.id === id);
		// A CAD Security's rate to CAD is always 1 (the server stores 1 whatever is posted).
		if (security?.currency === 'CAD') {
			$form.fxRate = '1';
			return;
		}
		if ($form.fxRate === '1') $form.fxRate = '';
		prefillFx(security, $form.date);
	}

	// The FX rate pre-fill (ADR 0001): stored USD/CAD on or before the date. A rate the user typed
	// (or the stored one of a Transaction being edited) is never overwritten, only an empty field
	// or the last rate this dialog pre-filled.
	let prefilled: string | undefined;

	function prefillFx(security: Security | undefined, date: string) {
		if (security?.currency !== 'USD') return;
		if ($form.fxRate !== '' && $form.fxRate !== prefilled) return;
		prefilled = fxRateOn(usdCadRates, date) ?? '';
		$form.fxRate = prefilled;
	}

	function onPick(security: Security) {
		picked = [...picked, security];
		chooseSecurity(security.id);
	}

	// Seed the form each time the dialog opens, and only then: `untrack` keeps a reload of the
	// page's data (after a pick, say) from wiping what has been typed.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			const t = transaction;
			$form = t
				? {
						type: t.type,
						date: t.date,
						accountId: t.accountId,
						securityId: t.securityId,
						quantity: t.quantity,
						price: t.price,
						commission: t.commission,
						fxRate: t.fxRate,
						note: t.note ?? ''
					}
				: blank();
			$errors = {};
			$message = undefined;
			prefilled = undefined;
		});
	});

	const securityLabel = (s: Security) => `${s.ticker} (${s.market}) · ${s.name}`;
	let accountName = $derived(accounts.find((a) => a.id === $form.accountId)?.name);
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>{transaction ? 'Edit transaction' : 'Add transaction'}</Dialog.Title>
			<Dialog.Description>
				To enter a holding you already have, add a buy with its original date and cost.
			</Dialog.Description>
		</Dialog.Header>

		<div class="space-y-2">
			<p class="text-sm font-medium">Find a security not listed below</p>
			<SecurityPicker {searchForm} {callsLeft} {onPick} />
		</div>

		<form
			class="space-y-4"
			method="POST"
			action={transaction ? '?/updateTransaction' : '?/createTransaction'}
			use:enhance
		>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}

			{#if transaction}
				<input type="hidden" name="id" value={transaction.id} />
			{/if}

			<div class="grid gap-4 sm:grid-cols-3">
				<div class="space-y-2">
					<Label for="transaction-type">Type</Label>
					<Select.Root type="single" bind:value={$form.type}>
						<Select.Trigger id="transaction-type" class="w-full">
							{TRANSACTION_TYPE_LABELS[$form.type]}
						</Select.Trigger>
						<Select.Content>
							{#each TRADE_TYPES as option (option)}
								<Select.Item value={option} label={TRANSACTION_TYPE_LABELS[option]} />
							{/each}
						</Select.Content>
					</Select.Root>
					<input type="hidden" name="type" value={$form.type} />
					{#if $errors.type}<p class="text-destructive text-sm">{$errors.type}</p>{/if}
				</div>

				<div class="space-y-2">
					<Label for="transaction-date">Date</Label>
					<Input
						id="transaction-date"
						name="date"
						type="date"
						bind:value={$form.date}
						onchange={(event) => prefillFx(chosen, event.currentTarget.value)}
						aria-invalid={$errors.date ? 'true' : undefined}
						required
					/>
					{#if $errors.date}<p class="text-destructive text-sm">{$errors.date}</p>{/if}
				</div>

				<div class="space-y-2">
					<Label for="transaction-account">Account</Label>
					<Select.Root type="single" bind:value={$form.accountId}>
						<Select.Trigger id="transaction-account" class="w-full">
							{accountName ?? 'Choose an account'}
						</Select.Trigger>
						<Select.Content>
							{#each accounts as account (account.id)}
								<Select.Item value={account.id} label={account.name} />
							{/each}
						</Select.Content>
					</Select.Root>
					<input type="hidden" name="accountId" value={$form.accountId} />
					{#if $errors.accountId}
						<p class="text-destructive text-sm">{$errors.accountId}</p>
					{/if}
				</div>
			</div>

			<div class="space-y-2">
				<Label for="transaction-security">Security</Label>
				<Select.Root type="single" value={$form.securityId} onValueChange={chooseSecurity}>
					<Select.Trigger id="transaction-security" class="w-full">
						<span class="truncate">
							{chosen ? securityLabel(chosen) : 'Pick a security, or search above'}
						</span>
					</Select.Trigger>
					<Select.Content>
						{#each choices as security (security.id)}
							<Select.Item value={security.id} label={securityLabel(security)} />
						{/each}
					</Select.Content>
				</Select.Root>
				<input type="hidden" name="securityId" value={$form.securityId} />
				{#if $errors.securityId}
					<p class="text-destructive text-sm">{$errors.securityId}</p>
				{/if}
			</div>

			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="transaction-quantity">Quantity</Label>
					<Input
						id="transaction-quantity"
						name="quantity"
						inputmode="decimal"
						autocomplete="off"
						placeholder="e.g. 12.5"
						bind:value={$form.quantity}
						aria-invalid={$errors.quantity ? 'true' : undefined}
						required
					/>
					{#if $errors.quantity}
						<p class="text-destructive text-sm">{$errors.quantity}</p>
					{/if}
				</div>

				<div class="space-y-2">
					<Label for="transaction-price">
						Price per share{chosen ? ` (${chosen.currency})` : ''}
					</Label>
					<Input
						id="transaction-price"
						name="price"
						inputmode="decimal"
						autocomplete="off"
						bind:value={$form.price}
						aria-invalid={$errors.price ? 'true' : undefined}
						required
					/>
					{#if $errors.price}<p class="text-destructive text-sm">{$errors.price}</p>{/if}
				</div>

				<div class="space-y-2">
					<Label for="transaction-commission">
						Commission{chosen ? ` (${chosen.currency})` : ''}, optional
					</Label>
					<Input
						id="transaction-commission"
						name="commission"
						inputmode="decimal"
						autocomplete="off"
						placeholder="0"
						bind:value={$form.commission}
						aria-invalid={$errors.commission ? 'true' : undefined}
					/>
					{#if $errors.commission}
						<p class="text-destructive text-sm">{$errors.commission}</p>
					{/if}
				</div>

				<div class="space-y-2">
					<Label for="transaction-fx">FX rate to CAD</Label>
					{#if isCad}
						<p class="text-muted-foreground py-2 text-sm">1 (a CAD security)</p>
						<input type="hidden" name="fxRate" value="1" />
					{:else}
						<Input
							id="transaction-fx"
							name="fxRate"
							inputmode="decimal"
							autocomplete="off"
							placeholder="CAD per USD, e.g. 1.3625"
							bind:value={$form.fxRate}
							aria-invalid={$errors.fxRate ? 'true' : undefined}
							required
						/>
					{/if}
					{#if $errors.fxRate}<p class="text-destructive text-sm">{$errors.fxRate}</p>{/if}
				</div>
			</div>

			<div class="space-y-2">
				<Label for="transaction-note">Note, optional</Label>
				<Textarea
					id="transaction-note"
					name="note"
					rows={2}
					maxlength={TRANSACTION_NOTE_MAX}
					bind:value={$form.note}
				/>
				{#if $errors.note}<p class="text-destructive text-sm">{$errors.note}</p>{/if}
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
