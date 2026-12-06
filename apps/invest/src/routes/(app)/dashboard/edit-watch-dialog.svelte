<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { updateWatchSchema, WATCH_NOTE_MAX } from '#lib/formSchemas/index.js';

	// Edits a Watchlist entry's target price and note. The target is shown split-adjusted; saving
	// it unchanged keeps the stored one, a new value is set in today's share terms.

	interface Props {
		open: boolean;
		entry: {
			id: string;
			ticker: string;
			currency: string;
			shownTarget: string | null;
			note: string | null;
		} | null;
	}

	let { open = $bindable(), entry }: Props = $props();

	const validators = zod4Client(updateWatchSchema);

	const { form, errors, message, enhance, submitting } = superForm(
		defaults({ id: '', targetPrice: '', note: '' }, validators),
		{
			id: 'updateWatch',
			validators,
			resetForm: false,
			onUpdate: ({ form }) => {
				// Read form.message, not $message: the store is only repopulated after onUpdate.
				// A warning (the moved alert is already met) still saved.
				if (!form.message || form.message.type === 'error') return;
				toast[form.message.type](form.message.text);
				open = false;
			},
			onError: ({ result }) => {
				toast.error(`Failed to save the watchlist entry: ${result.error.message}`);
			}
		}
	);

	// Seed the form each time the dialog opens, and only then.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			$form = {
				id: entry?.id ?? '',
				targetPrice: entry?.shownTarget ?? '',
				note: entry?.note ?? ''
			};
			$errors = {};
			$message = undefined;
		});
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Edit {entry?.ticker ?? 'watchlist entry'}</Dialog.Title>
			<Dialog.Description>
				Leave the target price blank to clear it. An armed "also alert me" alert moves with a new
				target.
			</Dialog.Description>
		</Dialog.Header>

		<form class="space-y-4" method="POST" action="?/updateWatch" use:enhance>
			{#if $message?.type === 'error'}
				<FormMessage type="error" text={$message.text} />
			{/if}
			<input type="hidden" name="id" value={$form.id} />

			<div class="space-y-2">
				<Label for="edit-watch-target">
					Target price{entry ? ` (${entry.currency})` : ''}
				</Label>
				<Input
					id="edit-watch-target"
					name="targetPrice"
					inputmode="decimal"
					autocomplete="off"
					bind:value={$form.targetPrice}
					aria-invalid={$errors.targetPrice ? 'true' : undefined}
				/>
				{#if $errors.targetPrice}
					<p class="text-destructive text-sm">{$errors.targetPrice}</p>
				{/if}
			</div>

			<div class="space-y-2">
				<Label for="edit-watch-note">Note</Label>
				<Textarea
					id="edit-watch-note"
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
					{$submitting ? 'Saving...' : 'Save'}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
