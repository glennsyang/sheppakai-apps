<script lang="ts">
	import CopyIcon from '@lucide/svelte/icons/copy';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';

	import { API_SCOPES, type ApiScope } from '#lib/api-scopes.js';
	import AdminApiKeysTable from '#lib/components/admin/AdminApiKeysTable.svelte';
	import LoadErrorAlert from '#lib/components/shared/LoadErrorAlert.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let revealedKey = $state<string | null>(null);

	async function copyToClipboard(text: string) {
		await navigator.clipboard.writeText(text);
		toast.success('Copied to clipboard.');
	}

	// svelte-ignore state_referenced_locally
	const { form, errors, enhance, submitting } = superForm(data.createApiKeyForm, {
		id: 'createApiKey',
		dataType: 'json',
		resetForm: true,
		onUpdate: ({ form, result }) => {
			if (form.message?.type === 'success') {
				toast.success(form.message.text);
				const resultData = result.data as { apiKey?: string } | undefined;
				revealedKey = resultData?.apiKey ?? null;
			} else if (form.message?.type === 'error') {
				toast.error(form.message.text);
			}
		},
		onError: ({ result }) => {
			toast.error(`Failed to create API key: ${result.error.message}`);
		}
	});

	function toggleScope(scope: ApiScope, checked: boolean) {
		if (checked) {
			if (!$form.scopes.includes(scope)) {
				$form.scopes = [...$form.scopes, scope];
			}
		} else {
			$form.scopes = $form.scopes.filter((s) => s !== scope);
		}
	}
</script>

<svelte:head>
	<title>API keys · Admin</title>
</svelte:head>

<LoadErrorAlert message={data.loadError} class="" />

<p class="text-muted-foreground text-sm">
	Keys for external tools (e.g. scripts or assistants) to drive Synapse via the
	<code class="bg-muted rounded px-1 py-0.5">/api/v1</code> API.
</p>

{#if revealedKey}
	<Card class="border-pen-warn bg-pen-warn/12 dark:border-pen-warn/30 dark:bg-pen-warn/18">
		<CardHeader>
			<CardTitle class="text-pen-warn dark:text-pen-warn">Copy your new API key now</CardTitle>
		</CardHeader>
		<CardContent class="space-y-2">
			<p class="text-pen-warn dark:text-pen-warn text-sm">
				This is the only time this key will be shown. Store it somewhere safe.
			</p>
			<div class="flex gap-2">
				<Input
					readonly
					value={revealedKey}
					class="border-pen-warn bg-card text-pen-warn dark:border-pen-warn/30 dark:bg-pen-warn/18 dark:text-pen-warn font-mono text-sm"
				/>
				<Button
					type="button"
					variant="outline"
					onclick={() => revealedKey && copyToClipboard(revealedKey)}
				>
					<CopyIcon class="size-4" />
					Copy
				</Button>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				class="text-pen-warn dark:text-pen-warn"
				onclick={() => (revealedKey = null)}
			>
				Done
			</Button>
		</CardContent>
	</Card>
{/if}

<Card>
	<CardHeader>
		<CardTitle>Create a new key</CardTitle>
	</CardHeader>
	<CardContent>
		<form method="POST" action="?/createApiKey" use:enhance class="space-y-4">
			<div>
				<Label for="key-name" class="mb-2 block">Name</Label>
				<Input
					id="key-name"
					name="name"
					bind:value={$form.name}
					placeholder="e.g. Personal assistant, script, etc."
					class={$errors.name ? 'border-destructive' : ''}
				/>
				{#if $errors.name}
					<p class="text-destructive mt-1 text-sm">{$errors.name}</p>
				{/if}
			</div>

			<div>
				<span class="mb-2 block text-sm font-medium">Scopes</span>
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
					{#each API_SCOPES as scope (scope)}
						<label class="flex items-center gap-2 text-sm">
							<Checkbox
								checked={$form.scopes.includes(scope)}
								onCheckedChange={(checked) => toggleScope(scope, Boolean(checked))}
							/>
							{scope}
						</label>
					{/each}
				</div>
				{#if $errors.scopes}
					<p class="text-destructive mt-1 text-sm">{$errors.scopes}</p>
				{/if}
			</div>

			<div>
				<Label for="key-expires" class="mb-2 block">Expires in (days)</Label>
				<Input
					id="key-expires"
					name="expiresInDays"
					type="number"
					min="1"
					max="365"
					bind:value={$form.expiresInDays}
					class="max-w-40"
				/>
			</div>

			<Button type="submit" disabled={$submitting}>
				{$submitting ? 'Creating...' : 'Create key'}
			</Button>
		</form>
	</CardContent>
</Card>

<AdminApiKeysTable apiKeys={data.apiKeys} />
