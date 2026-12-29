<script lang="ts">
	import { enhance } from '$app/forms';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { toast } from 'svelte-sonner';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import type { z } from 'zod';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import type { searchSecuritiesSchema } from '#lib/formSchemas/index.js';
	import { SECURITY_TYPE_LABELS, type Security, type SecurityValues } from '#lib/securities.js';

	// Searches on Enter only: every search spends one call of the daily budget. The page must spread
	// `securityPickerActions` and `loadSecurityPicker()` into its actions and load.

	interface Props {
		searchForm: SuperValidated<z.infer<typeof searchSecuritiesSchema>>;
		callsLeft: number | null;
		onPick?: (security: Security) => void;
	}

	let { searchForm, callsLeft, onPick }: Props = $props();

	// Follows the page's load until a search answers.
	let left = $derived(callsLeft);
	let results = $state<SecurityValues[] | null>(null);
	let picking = $state<string | null>(null);

	type SearchData = { results?: SecurityValues[]; callsLeft?: number | null };

	// svelte-ignore state_referenced_locally
	const {
		form,
		errors,
		message,
		enhance: searchEnhance,
		submitting
	} = superForm(searchForm, {
		id: 'searchSecurities',
		resetForm: false,
		invalidateAll: false,
		onUpdate: ({ result }) => {
			const data = result.data as SearchData;
			if (data.callsLeft !== undefined) left = data.callsLeft;
			results = result.type === 'success' ? (data.results ?? []) : null;
		},
		onError: ({ result }) => {
			toast.error(`Search failed: ${result.error.message}`);
		}
	});

	const key = (hit: SecurityValues) => `${hit.ticker}.${hit.market}`;
</script>

<div class="space-y-3">
	<form method="POST" action="?/searchSecurities" use:searchEnhance class="space-y-2">
		<div class="flex items-center gap-2">
			<label for="security-search" class="sr-only">Search for a security</label>
			<Input
				id="security-search"
				name="query"
				type="search"
				placeholder="Ticker or company name, then Enter"
				autocomplete="off"
				bind:value={$form.query}
				aria-invalid={$errors.query ? 'true' : undefined}
				aria-describedby={left === null ? undefined : 'security-search-calls'}
			/>
			<Button type="submit" size="icon" variant="outline" disabled={$submitting || left === 0}>
				<SearchIcon class="size-4" />
				<span class="sr-only">Search</span>
			</Button>
			{#if left !== null}
				<span
					id="security-search-calls"
					class="text-muted-foreground shrink-0 text-xs whitespace-nowrap tabular-nums"
				>
					{left}
					{left === 1 ? 'call' : 'calls'} left today
				</span>
			{/if}
		</div>
		{#if $errors.query}
			<p class="text-destructive text-sm">{$errors.query[0]}</p>
		{/if}
		{#if $message?.type === 'error'}
			<FormMessage type="error" text={$message.text} />
		{/if}
	</form>

	{#if results?.length === 0}
		<p class="text-muted-foreground text-sm">
			No TSX or US listings in CAD or USD match that search.
		</p>
	{:else if results}
		<ul class="divide-y rounded-md border">
			{#each results as hit (key(hit))}
				<li>
					<form
						method="POST"
						action="?/pickSecurity"
						class="flex items-center gap-3 px-3 py-2"
						{@attach enhance(() => {
							picking = key(hit);
							return async ({ result, update }) => {
								picking = null;
								const { type, text } = actionMessage(result, {
									success: 'Security added.',
									error: 'Could not add that security.'
								});
								toast[type](text);
								if (result.type === 'success') {
									const picked = (result.data as { security?: Security } | undefined)?.security;
									if (picked) onPick?.(picked);
									results = null;
								}
								// SvelteKit 3 navigates to the action's route by default.
								await update({ navigate: false, reset: false });
							};
						})}
					>
						<input type="hidden" name="ticker" value={hit.ticker} />
						<input type="hidden" name="market" value={hit.market} />
						<input type="hidden" name="name" value={hit.name} />
						<input type="hidden" name="type" value={hit.type} />
						<input type="hidden" name="currency" value={hit.currency} />
						<input type="hidden" name="isin" value={hit.isin ?? ''} />
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium">
								{hit.ticker} <span class="text-muted-foreground font-normal">{hit.market}</span>
							</p>
							<p class="text-muted-foreground truncate text-xs">{hit.name}</p>
						</div>
						<Badge variant="outline">{SECURITY_TYPE_LABELS[hit.type]}</Badge>
						<Badge variant="secondary">{hit.currency}</Badge>
						<Button type="submit" size="sm" disabled={picking !== null}>
							{picking === key(hit) ? 'Adding...' : 'Pick'}
						</Button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</div>
