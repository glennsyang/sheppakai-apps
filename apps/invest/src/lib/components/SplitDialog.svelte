<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import type { z } from 'zod';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { createSplitSchema } from '#lib/formSchemas/index.js';
	import type { Security } from '#lib/securities.js';

	// One dialog for adding a Split the provider missed and correcting a wrong one. Correcting a
	// provider Split saves it as the user's own; the Daily update never overwrites it.

	type FormValues = z.infer<typeof createSplitSchema>;

	interface Props {
		open: boolean;
		/** The Split being corrected, or `null` to add one. */
		split: (FormValues & { id: string }) | null;
		securities: Security[];
		/** The Security a new Split starts on (the Security page's own). */
		defaultSecurityId?: string;
	}

	let { open = $bindable(), split, securities, defaultSecurityId = '' }: Props = $props();

	const validators = zod4Client(createSplitSchema);

	const blank = (): FormValues => ({
		securityId: defaultSecurityId,
		exDate: '',
		numerator: '',
		denominator: ''
	});

	const { form, errors, message, enhance, submitting } = superForm(defaults(blank(), validators), {
		id: 'split',
		validators,
		resetForm: false,
		onUpdate: ({ form }) => {
			// Read form.message, not $message: the store is only repopulated after onUpdate.
			if (form.message?.type !== 'success') return;
			toast.success(form.message.text);
			open = false;
		},
		onError: ({ result }) => {
			toast.error(`Failed to save split: ${result.error.message}`);
		}
	});

	// Seed the form each time the dialog opens, and only then.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			const s = split;
			$form = s
				? {
						securityId: s.securityId,
						exDate: s.exDate,
						numerator: s.numerator,
						denominator: s.denominator
					}
				: blank();
			$errors = {};
			$message = undefined;
		});
	});

	const securityLabel = (s: Security) => `${s.ticker} (${s.market}) · ${s.name}`;
	let chosen = $derived(securities.find((s) => s.id === $form.securityId));
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>{split ? 'Correct split' : 'Add split'}</Dialog.Title>
			<Dialog.Description>
				From the ex-date, every holding of the security gets this many new shares for each old
				share, at the same cost. Use fewer new shares than old for a consolidation.
			</Dialog.Description>
		</Dialog.Header>

		<form
			class="space-y-4"
			method="POST"
			action={split ? '?/updateSplit' : '?/createSplit'}
			use:enhance
		>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}

			{#if split}
				<input type="hidden" name="id" value={split.id} />
			{/if}

			<div class="space-y-2">
				<Label for="split-security">Security</Label>
				<Select.Root
					type="single"
					value={$form.securityId}
					onValueChange={(id) => ($form.securityId = id)}
				>
					<Select.Trigger id="split-security" class="w-full">
						<span class="truncate">{chosen ? securityLabel(chosen) : 'Pick a security'}</span>
					</Select.Trigger>
					<Select.Content>
						{#each securities as security (security.id)}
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
					<Label for="split-ex-date">Ex-date</Label>
					<Input
						id="split-ex-date"
						name="exDate"
						type="date"
						bind:value={$form.exDate}
						aria-invalid={$errors.exDate ? 'true' : undefined}
						required
					/>
					{#if $errors.exDate}<p class="text-destructive text-sm">{$errors.exDate}</p>{/if}
				</div>

				<div class="space-y-2">
					<Label for="split-numerator">New shares</Label>
					<Input
						id="split-numerator"
						name="numerator"
						inputmode="decimal"
						autocomplete="off"
						placeholder="e.g. 2"
						bind:value={$form.numerator}
						aria-invalid={$errors.numerator ? 'true' : undefined}
						required
					/>
					{#if $errors.numerator}<p class="text-destructive text-sm">{$errors.numerator}</p>{/if}
				</div>

				<div class="space-y-2">
					<Label for="split-denominator">Old shares</Label>
					<Input
						id="split-denominator"
						name="denominator"
						inputmode="decimal"
						autocomplete="off"
						placeholder="e.g. 1"
						bind:value={$form.denominator}
						aria-invalid={$errors.denominator ? 'true' : undefined}
						required
					/>
					{#if $errors.denominator}
						<p class="text-destructive text-sm">{$errors.denominator}</p>
					{/if}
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
