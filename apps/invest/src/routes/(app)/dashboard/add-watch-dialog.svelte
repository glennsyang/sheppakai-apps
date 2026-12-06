<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';
	import type { z } from 'zod';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import SecurityPicker from '#lib/components/SecurityPicker.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import {
		createWatchSchema,
		searchSecuritiesSchema,
		WATCH_NOTE_MAX
	} from '#lib/formSchemas/index.js';
	import type { Security } from '#lib/securities.js';

	// Adds a Security (picked from those stored, or found with the shared picker) to the
	// Watchlist, with an optional target price and note. "Also alert me" arms a matching
	// *close at or below* Alert at the target price in the same step.

	interface Props {
		open: boolean;
		watchForm: SuperValidated<z.infer<typeof createWatchSchema>>;
		searchForm: SuperValidated<z.infer<typeof searchSecuritiesSchema>>;
		callsLeft: number | null;
		securities: Security[];
		/** Securities already on the watchlist: left out of the choices. */
		watchedIds: string[];
	}

	let {
		open = $bindable(),
		watchForm,
		searchForm,
		callsLeft,
		securities,
		watchedIds
	}: Props = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors, message, enhance, submitting, reset } = superForm(watchForm, {
		id: 'addWatch',
		validators: zod4Client(createWatchSchema),
		// Picking a Security reloads the page's data, which must not wipe what has been typed.
		resetForm: false,
		onUpdate: ({ form }) => {
			// Read form.message, not $message: the store is only repopulated after onUpdate.
			if (form.message?.type === 'error' || !form.message) return;
			toast[form.message.type](form.message.text);
			open = false;
		},
		onError: ({ result }) => {
			toast.error(`Failed to add to your watchlist: ${result.error.message}`);
		}
	});

	// Start blank each time the dialog opens.
	$effect(() => {
		if (open) untrack(() => reset());
	});

	// Picked Securities not yet in `securities` (the page's data reloads just after a pick).
	let picked = $state<Security[]>([]);
	let choices = $derived(
		[...securities, ...picked.filter((p) => !securities.some((s) => s.id === p.id))].filter(
			(s) => !watchedIds.includes(s.id)
		)
	);
	let chosen = $derived(choices.find((s) => s.id === $form.securityId));

	function onPick(security: Security) {
		picked = [...picked, security];
		$form.securityId = security.id;
	}

	const securityLabel = (s: Security) => `${s.ticker} (${s.market}) · ${s.name}`;
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Add to watchlist</Dialog.Title>
			<Dialog.Description>
				A watched security counts toward the securities the daily update can track.
			</Dialog.Description>
		</Dialog.Header>

		<div class="space-y-2">
			<p class="text-sm font-medium">Find a security not listed below</p>
			<SecurityPicker {searchForm} {callsLeft} {onPick} />
		</div>

		<form class="space-y-4" method="POST" action="?/addWatch" use:enhance>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}

			<div class="space-y-2">
				<Label for="watch-security">Security</Label>
				<Select.Root type="single" bind:value={$form.securityId}>
					<Select.Trigger id="watch-security" class="w-full">
						<span class="truncate">
							{chosen ? securityLabel(chosen) : 'Pick a security, or search above'}
						</span>
					</Select.Trigger>
					<Select.Content>
						{#each choices as option (option.id)}
							<Select.Item value={option.id} label={securityLabel(option)} />
						{/each}
					</Select.Content>
				</Select.Root>
				<input type="hidden" name="securityId" value={$form.securityId} />
				{#if $errors.securityId}
					<p class="text-destructive text-sm">{$errors.securityId}</p>
				{/if}
			</div>

			<div class="space-y-2">
				<Label for="watch-target">
					Target price{chosen ? ` (${chosen.currency})` : ''}
					<span class="text-muted-foreground font-normal">(optional)</span>
				</Label>
				<Input
					id="watch-target"
					name="targetPrice"
					inputmode="decimal"
					autocomplete="off"
					placeholder="e.g. 140"
					bind:value={$form.targetPrice}
					aria-invalid={$errors.targetPrice ? 'true' : undefined}
				/>
				{#if $errors.targetPrice}
					<p class="text-destructive text-sm">{$errors.targetPrice}</p>
				{/if}
			</div>

			<div class="flex items-center gap-2">
				<Checkbox id="watch-also-alert" bind:checked={$form.alsoAlert} />
				<Label for="watch-also-alert" class="font-normal">
					Also alert me when it closes at or below the target price
				</Label>
				<input type="hidden" name="alsoAlert" value={$form.alsoAlert ? 'true' : 'false'} />
			</div>

			<div class="space-y-2">
				<Label for="watch-note">
					Note <span class="text-muted-foreground font-normal">(optional)</span>
				</Label>
				<Textarea
					id="watch-note"
					name="note"
					rows={2}
					maxlength={WATCH_NOTE_MAX}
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
					{$submitting ? 'Adding...' : 'Add'}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
