<script lang="ts">
	import CopyIcon from '@lucide/svelte/icons/copy';
	import KeyRoundIcon from '@lucide/svelte/icons/key-round';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';

	import { columns } from './api-keys-columns';
	import type { ApiKeysData } from './api-keys-load';
	import LoadErrorBanner from './LoadErrorBanner.svelte';
	import SectionHeader from './SectionHeader.svelte';
	import DataTable from './table/DataTable.svelte';
	import Button from './ui/Button.svelte';
	import Checkbox from './ui/Checkbox.svelte';
	import Input from './ui/Input.svelte';

	let { data, scopes }: { data: ApiKeysData; scopes: readonly string[] } = $props();

	let revealedKey = $state<string | null>(null);

	const defaultExpiry = $derived(data.createForm.data.expiresInDays);

	// Created once at init, not in $derived: re-running superForm when `data` changes tears down
	// the old instance, which removes the <form> it enhanced from the DOM.
	// svelte-ignore state_referenced_locally
	const { form, errors, enhance, submitting } = superForm(data.createForm, {
		dataType: 'json',
		resetForm: true,
		onUpdate: ({ form, result }) => {
			// `$message` is still cleared at this point; read form.message.
			if (form.message?.type === 'success') {
				toast.success(form.message.text);
				const resultData = result.data as { apiKey?: string } | undefined;
				revealedKey = resultData?.apiKey ?? null;
			} else if (form.message?.type === 'error') {
				toast.error(form.message.text);
			}
		},
		onError: () => {
			toast.error('Failed to create API key. Please try again.');
		}
	});

	function toggleScope(scope: string, checked: boolean) {
		$form.scopes = checked
			? [...new Set([...$form.scopes, scope])]
			: $form.scopes.filter((s) => s !== scope);
	}

	async function copyRevealedKey() {
		if (!revealedKey) return;
		try {
			await navigator.clipboard.writeText(revealedKey);
			toast.success('Copied to clipboard.');
		} catch {
			toast.error("Couldn't copy the key. Select it and copy it yourself.");
		}
	}
</script>

<svelte:head>
	<title>API keys · Admin</title>
</svelte:head>

{#snippet fieldError(id: string, messages: string[] | undefined)}
	{#if messages}
		<p {id} class="text-destructive text-xs">{messages.join(' ')}</p>
	{/if}
{/snippet}

<SectionHeader
	title="API keys"
	description="Scoped keys that let outside tools, like a service account or an assistant, use the API"
/>

{#if revealedKey}
	<section
		class="bg-card text-card-foreground border-border flex flex-col gap-3 rounded-xl border p-4 sm:p-5"
		aria-live="polite"
	>
		<div class="flex items-start gap-3">
			<KeyRoundIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<div>
				<h3 class="text-sm font-semibold">Copy your new key now</h3>
				<p class="text-muted-foreground text-sm">
					This is the only time it will be shown. Store it somewhere safe.
				</p>
			</div>
		</div>
		<div class="flex flex-col gap-2 sm:flex-row">
			<Input readonly value={revealedKey} class="font-mono" aria-label="New API key" />
			<div class="flex gap-2">
				<Button variant="primary" onclick={copyRevealedKey}>
					<CopyIcon />
					Copy
				</Button>
				<Button onclick={() => (revealedKey = null)}>Done</Button>
			</div>
		</div>
	</section>
{/if}

<section
	class="bg-card text-card-foreground border-border grid gap-x-8 gap-y-4 rounded-xl border p-4 sm:p-6 lg:grid-cols-[16rem_minmax(0,1fr)]"
>
	<div>
		<h3 class="text-base font-semibold tracking-tight">New key</h3>
		<p class="text-muted-foreground mt-1 text-sm">Give it only the scopes the tool needs.</p>
	</div>
	<!-- `novalidate`: the browser's own popup would stop the expiry error reaching the field. -->
	<form
		method="POST"
		action="?/createApiKey"
		novalidate
		use:enhance
		class="flex max-w-2xl flex-col gap-5"
	>
		<div class="flex flex-col gap-2">
			<label for="key-name" class="text-sm leading-none font-medium">Name</label>
			<Input
				id="key-name"
				name="name"
				autocomplete="off"
				bind:value={$form.name}
				placeholder="e.g. Household assistant"
				aria-invalid={$errors.name ? 'true' : undefined}
				aria-describedby={$errors.name ? 'key-name-error' : undefined}
			/>
			{@render fieldError('key-name-error', $errors.name)}
		</div>

		<fieldset
			class="flex flex-col gap-2"
			aria-describedby={$errors.scopes?._errors ? 'key-scopes-error' : undefined}
		>
			<legend class="mb-2 text-sm font-medium">Scopes</legend>
			<div class="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
				{#each scopes as scope (scope)}
					<label
						class="hover:bg-muted/60 -mx-2 flex min-h-11 items-center gap-2.5 rounded-md px-2 font-mono text-xs md:min-h-8"
					>
						<Checkbox
							checked={$form.scopes.includes(scope)}
							onchange={(checked) => toggleScope(scope, checked)}
						/>
						{scope}
					</label>
				{/each}
			</div>
			{@render fieldError('key-scopes-error', $errors.scopes?._errors)}
		</fieldset>

		<div class="flex flex-col gap-2">
			<label for="key-expires" class="text-sm leading-none font-medium">Expires after (days)</label>
			<!-- An emptied number input binds null, which would be read as 0 days, not as "no expiry". -->
			<Input
				id="key-expires"
				name="expiresInDays"
				type="number"
				inputmode="numeric"
				min="1"
				max="365"
				bind:value={() => $form.expiresInDays, (days) => ($form.expiresInDays = days ?? undefined)}
				placeholder={defaultExpiry ? `${defaultExpiry}` : 'Never'}
				aria-invalid={$errors.expiresInDays ? 'true' : undefined}
				aria-describedby={
					$errors.expiresInDays ? 'key-expires-hint key-expires-error' : 'key-expires-hint'
				}
				class="max-w-40 tabular-nums"
			/>
			<p id="key-expires-hint" class="text-muted-foreground text-xs">
				{defaultExpiry
					? `Every key expires. Leave empty for ${defaultExpiry} days.`
					: 'Leave empty for a key that never expires.'}
			</p>
			{@render fieldError('key-expires-error', $errors.expiresInDays)}
		</div>

		<div>
			<Button type="submit" variant="primary" disabled={$submitting} aria-busy={$submitting}>
				{$submitting ? 'Creating…' : 'Create key'}
			</Button>
		</div>
	</form>
</section>

{#if data.loadError}
	<LoadErrorBanner message={data.loadError} />
{:else}
	<DataTable
		{columns}
		data={data.apiKeys}
		defaultPageSize={10}
		searchable={data.apiKeys.length > 10}
		searchPlaceholder="Search keys, owners or scopes…"
		emptyMessage="No API keys yet."
	/>
{/if}
