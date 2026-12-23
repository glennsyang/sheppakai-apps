<script lang="ts">
	import { applyAction, enhance, type SubmitFunction } from '$app/forms';
	import BellIcon from '@lucide/svelte/icons/bell';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { actionMessage } from '@sheppakai/shared/action-message';

	import { type AiAnalysis, ANALYZE_FAILED, newerStance, STANCE_LABELS } from '#lib/ai-analysis.js';
	import BuyWithPicker from '#lib/components/BuyWithPicker.svelte';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatMoney, formatPercent, formatSignedMoney } from '#lib/decimal.js';
	import { tone } from '#lib/tone.js';
	import { formatDaysAgo, formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageData } from './$types';
	import AddWatchDialog from './add-watch-dialog.svelte';
	import AiAnalysisDialog, { type AnalyzeRun } from './ai-analysis-dialog.svelte';
	import EditWatchDialog from './edit-watch-dialog.svelte';

	// The dashboard's Watchlist tab: Security + name + bell + latest Stance, Close, Change since
	// added + date added, Target price (with its distance from the close), Could buy (the shares the
	// picked Account's Cash buys at the close) and Note. Baseline and target are split-adjusted to
	// the close's share terms, with a hint when a Split changed them.

	let {
		watchlist,
		couldBuy,
		armedSecurityIds,
		aiAnalysisOn,
		stances,
		today,
		watchForm,
		searchForm,
		callsLeft,
		securities
	}: Pick<
		PageData,
		| 'watchlist'
		| 'couldBuy'
		| 'armedSecurityIds'
		| 'aiAnalysisOn'
		| 'stances'
		| 'today'
		| 'watchForm'
		| 'searchForm'
		| 'callsLeft'
		| 'securities'
	> = $props();

	type Row = (typeof watchlist)[number];

	let addOpen = $state(false);
	let editing = $state<Row | null>(null);
	let editOpen = $state(false);
	let removing = $state<Row | null>(null);
	let removeOpen = $state(false);

	// Assigned when Analyze answers, as that doesn't reload the page; the next load replaces it.
	let latestStances = $derived(stances);
	let analyzing = $state<AnalyzeRun | null>(null);
	let analyzeOpen = $state(false);

	function analyze(row: Row): ReturnType<SubmitFunction> {
		analyzing = {
			entryId: row.id,
			ticker: row.ticker,
			currency: row.currency,
			running: true,
			analysis: null,
			error: null
		};
		analyzeOpen = true;
		// The `$state` proxy, so writing the answer to it updates the dialog.
		return answerTo(analyzing);
	}

	/** Keeps the AI analysis there is, so a refused or failed Run again doesn't lose it. */
	function runAgain(run: AnalyzeRun): ReturnType<SubmitFunction> {
		run.running = true;
		run.error = null;
		return answerTo(run);
	}

	/**
	 * Writes the answer to the run that asked, not to whichever the dialog now shows, so a slow one
	 * never replaces another Security's.
	 */
	function answerTo(run: AnalyzeRun): ReturnType<SubmitFunction> {
		return async ({ result }) => {
			run.running = false;
			// The session expired: go to sign-in, which a retry in the dialog never would.
			if (result.type === 'redirect') {
				analyzeOpen = false;
				await applyAction(result);
				return;
			}
			const data = result.type === 'success' ? result.data : undefined;
			const analysis = (data as { analysis?: AiAnalysis } | undefined)?.analysis;
			if (analysis) {
				run.analysis = analysis;
				latestStances = {
					...latestStances,
					[run.entryId]: newerStance(latestStances[run.entryId], analysis)
				};
			} else {
				run.error = actionMessage(result, { success: ANALYZE_FAILED, error: ANALYZE_FAILED }).text;
			}
		};
	}

	function startEdit(row: Row) {
		editing = row;
		editOpen = true;
	}

	function startRemove(row: Row) {
		removing = row;
		removeOpen = true;
	}

	/**
	 * An armed Alert stays when its entry goes (an Alert belongs to the Security), and keeps the
	 * Security tracked: say so, since it still takes one of the tracked slots.
	 */
	function removeMessage(row: Row | null): string {
		if (!row) return 'Remove this entry?';
		const ask = `Take ${row.ticker} off your watchlist?`;
		if (!armedSecurityIds.includes(row.securityId)) return ask;
		return (
			`${ask} Its armed alerts stay on, so ${row.ticker} still counts toward your tracked ` +
			'securities. Delete them on the Alerts page to free its slot.'
		);
	}

	let watchedIds = $derived(watchlist.map((r) => r.securityId));
</script>

<div class="space-y-3">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<BuyWithPicker {couldBuy} />
		<Button class="ml-auto" size="sm" onclick={() => (addOpen = true)}>
			<PlusIcon class="size-4" aria-hidden="true" />
			Add to watchlist
		</Button>
	</div>

	{#if watchlist.length === 0}
		<Card.Root>
			<Card.Content class="flex flex-col items-center gap-2 py-10 text-center">
				<EyeIcon class="text-muted-foreground size-8" aria-hidden="true" />
				<p class="font-medium">Nothing on your watchlist</p>
				<p class="text-muted-foreground text-sm">
					Add a security you're thinking of buying, with a target price if you have one.
				</p>
			</Card.Content>
		</Card.Root>
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Security</Table.Head>
						<Table.Head class="text-right">Close</Table.Head>
						<Table.Head class="text-right">Change since added</Table.Head>
						<Table.Head class="text-right">Target price</Table.Head>
						{#if couldBuy.chosen}
							<Table.Head class="text-right">Could buy</Table.Head>
						{/if}
						<Table.Head>Note</Table.Head>
						<Table.Head class="w-32"><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each watchlist as row (row.id)}
						{const latest = $derived(latestStances[row.id])}
						<Table.Row>
							<Table.Cell>
								<a class="font-medium hover:underline" href="/securities/{row.securityId}">
									{row.ticker}
								</a>
								<span class="text-muted-foreground text-xs">{row.market}</span>
								{#if armedSecurityIds.includes(row.securityId)}
									<BellIcon class="text-warning ml-1 inline size-3.5" aria-label="Alert armed" />
								{/if}
								<div class="text-muted-foreground max-w-48 truncate text-xs">{row.name}</div>
								{#if latest}
									<Badge variant="outline" class="mt-1 rounded-md">
										{STANCE_LABELS[latest.stance]} · {formatDaysAgo(latest.day, today)}
									</Badge>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.latestClose === null}
									<span class="text-muted-foreground text-xs italic">awaiting price</span>
								{:else}
									{formatMoney(row.latestClose.close)}
									<span class="text-muted-foreground text-xs">{row.currency}</span>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.changeSinceAdded === null}
									<span class="text-muted-foreground">—</span>
								{:else}
									<div class={tone(row.changeSinceAdded)}>
										{row.changeSinceAddedPct === null ? '' : formatPercent(row.changeSinceAddedPct)}
										<span class="text-xs">{formatSignedMoney(row.changeSinceAdded)}</span>
									</div>
								{/if}
								<div class="text-muted-foreground text-xs">
									since {formatLocalTimestamp(row.addedDate)}
								</div>
								{#if row.baselineSplitAdjusted && row.baselineClose !== null}
									<div
										class="text-muted-foreground text-xs"
										title="Added at ${formatMoney(row.baselineClose)} before a split"
									>
										split-adjusted
									</div>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.shownTarget === null}
									<span class="text-muted-foreground">—</span>
								{:else}
									{formatMoney(row.shownTarget)}
									<span class="text-muted-foreground text-xs">{row.currency}</span>
									{#if row.targetDistancePct !== null}
										<div class="text-muted-foreground text-xs">
											{formatPercent(row.targetDistancePct)} from close
										</div>
									{/if}
								{/if}
								{#if row.targetSplitAdjusted && row.targetPrice !== null}
									<div
										class="text-muted-foreground text-xs"
										title="Set at ${formatMoney(row.targetPrice)} before a split"
									>
										split-adjusted
									</div>
								{/if}
							</Table.Cell>
							{#if couldBuy.chosen}
								<Table.Cell class="text-right tabular-nums">
									{#if row.couldBuy === null}
										<span class="text-muted-foreground">—</span>
									{:else}
										{row.couldBuy}
										<span class="text-muted-foreground text-xs">shares</span>
									{/if}
								</Table.Cell>
							{/if}
							<Table.Cell class="text-muted-foreground max-w-64 text-sm whitespace-normal">
								{row.note ?? ''}
							</Table.Cell>
							<Table.Cell>
								<div class="flex justify-end gap-1">
									{#if aiAnalysisOn}
										<form method="POST" action="?/analyze" use:enhance={() => analyze(row)}>
											<input type="hidden" name="id" value={row.id} />
											<Button type="submit" size="sm" variant="ghost">Analyze</Button>
										</form>
									{/if}
									<Button size="sm" variant="ghost" onclick={() => startEdit(row)}>Edit</Button>
									<Button size="sm" variant="ghost" onclick={() => startRemove(row)}>Remove</Button>
								</div>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}
</div>

<AddWatchDialog
	bind:open={addOpen}
	{watchForm}
	{searchForm}
	{callsLeft}
	{securities}
	{watchedIds}
/>

<EditWatchDialog bind:open={editOpen} entry={editing} />

<AiAnalysisDialog bind:open={analyzeOpen} run={analyzing} onRunAgain={runAgain} />

<ConfirmModal
	bind:open={removeOpen}
	title="Remove from watchlist"
	message={removeMessage(removing)}
	confirmButtonText="Remove"
	id={removing?.id}
	actionUrl="?/removeWatch"
/>
