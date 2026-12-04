<script lang="ts">
	import { untrack } from 'svelte';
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
	import * as Select from '#lib/components/ui/select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { createDividendSchema } from '#lib/formSchemas/index.js';
	import { fxRateOn, type StoredFxRate } from '#lib/fx.js';
	import type { Security } from '#lib/securities.js';
	import { TRANSACTION_NOTE_MAX, type TransactionValues } from '#lib/transactions.js';

	// One dialog for adding and editing a Dividend. A Dividend needs a Buy of its Security in its
	// Account, so the Security list holds only those bought there and there is no search.

	type FormValues = z.infer<typeof createDividendSchema>;

	interface Props {
		open: boolean;
		/** The Dividend being edited, or `null` to add one. */
		dividend: (TransactionValues & { id: string }) | null;
		accounts: Account[];
		/** Stored USD/CAD, oldest first, for the FX rate pre-fill. */
		usdCadRates: StoredFxRate[];
		securities: Security[];
		/** The Account and Security of every Buy, to offer only Securities bought in an Account. */
		buys: { accountId: string; securityId: string }[];
	}

	let { open = $bindable(), dividend, accounts, usdCadRates, securities, buys }: Props = $props();

	const validators = zod4Client(createDividendSchema);

	function blank(): FormValues {
		return {
			// Today in the viewer's time zone, as YYYY-MM-DD.
			date: new Date().toLocaleDateString('en-CA'),
			accountId: accounts[0]?.id ?? '',
			securityId: '',
			amount: '',
			withholdingTax: '',
			fxRate: '',
			note: ''
		};
	}

	const { form, errors, message, enhance, submitting } = superForm(defaults(blank(), validators), {
		id: 'dividend',
		validators,
		resetForm: false,
		onUpdate: ({ form }) => {
			// Read form.message, not $message: the store is only repopulated after onUpdate.
			if (form.message?.type !== 'success') return;
			toast.success(form.message.text);
			open = false;
		},
		onError: ({ result }) => {
			toast.error(`Failed to save dividend: ${result.error.message}`);
		}
	});

	let choices = $derived(
		securities.filter((s) =>
			buys.some((b) => b.accountId === $form.accountId && b.securityId === s.id)
		)
	);
	let chosen = $derived(securities.find((s) => s.id === $form.securityId));
	let isCad = $derived(chosen?.currency === 'CAD');
	let accountName = $derived(accounts.find((a) => a.id === $form.accountId)?.name);

	function chooseAccount(id: string) {
		$form.accountId = id;
		if (!buys.some((b) => b.accountId === id && b.securityId === $form.securityId)) {
			$form.securityId = '';
		}
	}

	function chooseSecurity(id: string) {
		$form.securityId = id;
		const security = securities.find((s) => s.id === id);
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

	// Seed the form each time the dialog opens, and only then.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			const d = dividend;
			$form = d
				? {
						date: d.date,
						accountId: d.accountId,
						securityId: d.securityId,
						amount: d.amount,
						withholdingTax: d.withholdingTax === '0' ? '' : d.withholdingTax,
						fxRate: d.fxRate,
						note: d.note ?? ''
					}
				: blank();
			$errors = {};
			$message = undefined;
			prefilled = undefined;
		});
	});

	const securityLabel = (s: Security) => `${s.ticker} (${s.market}) · ${s.name}`;
	let currency = $derived(chosen ? ` (${chosen.currency})` : '');
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>{dividend ? 'Edit dividend' : 'Add dividend'}</Dialog.Title>
			<Dialog.Description>
				Enter the cash actually received on the payment date, after any withholding tax.
			</Dialog.Description>
		</Dialog.Header>

		<form
			class="space-y-4"
			method="POST"
			action={dividend ? '?/updateDividend' : '?/createDividend'}
			use:enhance
		>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}

			{#if dividend}
				<input type="hidden" name="id" value={dividend.id} />
			{/if}

			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-2">
					<Label for="dividend-date">Payment date</Label>
					<Input
						id="dividend-date"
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
					<Label for="dividend-account">Account</Label>
					<Select.Root type="single" value={$form.accountId} onValueChange={chooseAccount}>
						<Select.Trigger id="dividend-account" class="w-full">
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
				<Label for="dividend-security">Security</Label>
				<Select.Root type="single" value={$form.securityId} onValueChange={chooseSecurity}>
					<Select.Trigger id="dividend-security" class="w-full" disabled={choices.length === 0}>
						<span class="truncate">
							{#if chosen}
								{securityLabel(chosen)}
							{:else if choices.length === 0}
								No buys in this account yet
							{:else}
								Pick a security
							{/if}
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

			<div class="grid gap-4 sm:grid-cols-3">
				<div class="space-y-2">
					<Label for="dividend-amount">Received{currency}</Label>
					<Input
						id="dividend-amount"
						name="amount"
						inputmode="decimal"
						autocomplete="off"
						placeholder="Net, e.g. 12.75"
						bind:value={$form.amount}
						aria-invalid={$errors.amount ? 'true' : undefined}
						required
					/>
					{#if $errors.amount}<p class="text-destructive text-sm">{$errors.amount}</p>{/if}
				</div>

				<div class="space-y-2">
					<Label for="dividend-withheld">Withheld{currency}, optional</Label>
					<Input
						id="dividend-withheld"
						name="withholdingTax"
						inputmode="decimal"
						autocomplete="off"
						placeholder="0"
						bind:value={$form.withholdingTax}
						aria-invalid={$errors.withholdingTax ? 'true' : undefined}
					/>
					{#if $errors.withholdingTax}
						<p class="text-destructive text-sm">{$errors.withholdingTax}</p>
					{/if}
				</div>

				<div class="space-y-2">
					<Label for="dividend-fx">FX rate to CAD</Label>
					{#if isCad}
						<p class="text-muted-foreground py-2 text-sm">1 (a CAD security)</p>
						<input type="hidden" name="fxRate" value="1" />
					{:else}
						<Input
							id="dividend-fx"
							name="fxRate"
							inputmode="decimal"
							autocomplete="off"
							placeholder="CAD per USD"
							bind:value={$form.fxRate}
							aria-invalid={$errors.fxRate ? 'true' : undefined}
							required
						/>
					{/if}
					{#if $errors.fxRate}<p class="text-destructive text-sm">{$errors.fxRate}</p>{/if}
				</div>
			</div>

			<div class="space-y-2">
				<Label for="dividend-note">Note, optional</Label>
				<Textarea
					id="dividend-note"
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
