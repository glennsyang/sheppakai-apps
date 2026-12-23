<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { toast } from 'svelte-sonner';

	import { ALERT_DIRECTION_LABELS } from '#lib/alerts.js';
	import { couldBuyText } from '#lib/cash.js';
	import BuyWithPicker from '#lib/components/BuyWithPicker.svelte';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import RowActionsMenu from '#lib/components/RowActionsMenu.svelte';
	import SectionHeader from '#lib/components/SectionHeader.svelte';
	import SplitDialog from '#lib/components/SplitDialog.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatMoney, formatPercent, formatSignedMoney } from '#lib/decimal.js';
	import { SECURITY_TYPE_LABELS } from '#lib/securities.js';
	import { formatRatio } from '#lib/splits.js';
	import { tone } from '#lib/tone.js';
	import { TRANSACTION_TYPE_LABELS } from '#lib/transactions.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageProps } from './$types';
	import AiAnalysisHistory from './ai-analysis-history.svelte';
	import PriceChart from './price-chart.svelte';

	let { data }: PageProps = $props();

	type SplitRow = (typeof data.splits)[number];

	const security = $derived(data.security);
	const cur = $derived(security.currency);
	const armed = $derived(data.alerts.filter((a) => a.state === 'armed'));
	const fired = $derived(data.alerts.filter((a) => a.state === 'fired'));
	const couldBuyLine = $derived(
		couldBuyText(data.couldBuy.chosen, data.couldBuy.shares, security.ticker)
	);

	let editing = $state<SplitRow | null>(null);
	let dialogOpen = $state(false);
	let deleting = $state<SplitRow | null>(null);
	let deleteOpen = $state(false);
	let busy = $state<string | null>(null);

	function startAdd() {
		editing = null;
		dialogOpen = true;
	}

	function startEdit(row: SplitRow) {
		editing = row;
		dialogOpen = true;
	}

	function startDelete(row: SplitRow) {
		deleting = row;
		deleteOpen = true;
	}

	/** Toasts a pending split's accept or dismiss and reloads the page's data, staying here. */
	function respond(id: string, success: string): ReturnType<SubmitFunction> {
		busy = id;
		return async ({ result, update }) => {
			const { type, text } = actionMessage(result, { success, error: 'That didn’t work.' });
			toast[type](text);
			await update({ navigate: false });
			busy = null;
		};
	}
</script>

<svelte:head>
	<title>{security.ticker} · Securities</title>
</svelte:head>

{#snippet empty(text: string)}
	<p class="text-muted-foreground py-4 text-center text-sm">{text}</p>
{/snippet}

<PageShell
	title={security.name}
	subtitle={`${security.ticker} · ${security.market} · ${SECURITY_TYPE_LABELS[security.type]} · ${cur}`}
>
	<Card.Root>
		<Card.Content class="flex flex-wrap items-end gap-x-8 gap-y-2">
			{#if data.latestClose}
				<div>
					<p class="text-muted-foreground text-xs">
						Latest close, {formatLocalTimestamp(data.latestClose.date)}
					</p>
					<p class="text-2xl font-semibold tabular-nums">
						{formatMoney(data.latestClose.close)}
						<span class="text-muted-foreground text-sm font-normal">{cur}</span>
					</p>
				</div>
				<div class={tone(data.latestClose.change)}>
					<p class="text-muted-foreground text-xs">Since the previous close</p>
					{#if data.latestClose.change === null}
						<p class="text-muted-foreground">—</p>
					{:else}
						<p class="text-lg font-medium tabular-nums">
							{formatSignedMoney(data.latestClose.change)}
							{#if data.latestClose.changePct !== null}
								<span class="text-sm">({formatPercent(data.latestClose.changePct)})</span>
							{/if}
						</p>
					{/if}
				</div>
			{:else}
				<p class="text-muted-foreground text-sm italic">
					Awaiting price: the next daily update fetches its closes.
				</p>
			{/if}
			{#if data.couldBuy.accounts.length > 0}
				<div class="ml-auto space-y-1 text-right">
					<BuyWithPicker couldBuy={data.couldBuy} />
					{#if couldBuyLine}
						<p class="font-medium tabular-nums">{couldBuyLine}</p>
					{/if}
				</div>
			{/if}
		</Card.Content>
	</Card.Root>

	<PriceChart
		history={data.chart}
		lines={data.lines}
		markers={data.markers}
		currency={cur}
		today={data.today}
	/>

	<SectionHeader title="Holdings" />
	{#if data.holdings.length === 0}
		{@render empty('Not held in any account.')}
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Account</Table.Head>
						<Table.Head class="text-right">Qty</Table.Head>
						<Table.Head class="text-right">Cost</Table.Head>
						<Table.Head class="text-right">Value</Table.Head>
						<Table.Head class="text-right">Today</Table.Head>
						<Table.Head class="text-right">Total return</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.holdings as row (row.accountId)}
						<Table.Row>
							<Table.Cell>{row.accountName}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{row.quantity}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{formatMoney(row.costNative)}
								<span class="text-muted-foreground text-xs">{cur}</span>
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.valueNative === null}
									<span class="text-muted-foreground text-xs italic">awaiting price</span>
								{:else}
									{formatMoney(row.valueNative)}
									<span class="text-muted-foreground text-xs">{cur}</span>
									{#if cur !== 'CAD' && row.valueCad !== null}
										<div class="text-muted-foreground text-xs">{formatMoney(row.valueCad)} CAD</div>
									{/if}
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums {tone(row.todayNative)}">
								{row.todayNative === null ? '—' : formatSignedMoney(row.todayNative)}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.totalReturnNative === null}
									<span class="text-muted-foreground">—</span>
								{:else}
									<div class={tone(row.totalReturnNative.amount)}>
										{row.totalReturnNative.pct === null
											? '—'
											: formatPercent(row.totalReturnNative.pct)}
										<span class="text-xs">
											{formatSignedMoney(row.totalReturnNative.amount)}
											{cur}
										</span>
									</div>
									{#if cur !== 'CAD' && row.totalReturnCad}
										<div class="text-xs {tone(row.totalReturnCad.amount)}">
											{formatSignedMoney(row.totalReturnCad.amount)} CAD
										</div>
									{/if}
								{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}

	<SectionHeader title="Transactions" />
	{#if data.transactions.length === 0}
		{@render empty('No transactions.')}
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Date</Table.Head>
						<Table.Head>Type</Table.Head>
						<Table.Head>Account</Table.Head>
						<Table.Head class="text-right">Quantity</Table.Head>
						<Table.Head class="text-right">Price</Table.Head>
						<Table.Head class="text-right">Realized gain / received</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.transactions as row (row.id)}
						<Table.Row>
							<Table.Cell class="whitespace-nowrap">{formatLocalTimestamp(row.date)}</Table.Cell>
							<Table.Cell>{TRANSACTION_TYPE_LABELS[row.type]}</Table.Cell>
							<Table.Cell class="text-muted-foreground">{row.accountName}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{row.type === 'dividend' ? '—' : row.quantity}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{row.type === 'dividend' ? '—' : formatMoney(row.price)}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.type === 'dividend'}
									{formatMoney(row.amount)} <span class="text-muted-foreground text-xs">{cur}</span>
								{:else if row.realizedNative !== null}
									<span class={tone(row.realizedNative)}>
										{formatSignedMoney(row.realizedNative)}
									</span>
									<span class="text-muted-foreground text-xs">{cur}</span>
								{:else}
									<span class="text-muted-foreground">—</span>
								{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}

	<SectionHeader title="Splits">
		{#snippet actions()}
			<Button variant="outline" onclick={startAdd}>
				<PlusIcon class="size-4" />
				Add split
			</Button>
		{/snippet}
	</SectionHeader>
	{#if data.splits.length === 0}
		{@render empty('No splits.')}
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Ex-date</Table.Head>
						<Table.Head>Ratio (new for old)</Table.Head>
						<Table.Head>From</Table.Head>
						<Table.Head>Status</Table.Head>
						<Table.Head class="w-12"><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.splits as row (row.id)}
						<Table.Row>
							<Table.Cell class="whitespace-nowrap">{formatLocalTimestamp(row.exDate)}</Table.Cell>
							<Table.Cell class="tabular-nums">
								{formatRatio(row.numerator, row.denominator)}
							</Table.Cell>
							<Table.Cell>{row.source === 'provider' ? 'Market data' : 'You'}</Table.Cell>
							<Table.Cell>
								{#if row.status === 'pending'}
									<div class="flex items-center gap-2">
										<span>Pending</span>
										<form
											method="POST"
											action="?/acceptSplit"
											use:enhance={() => respond(row.id, 'Split accepted.')}
										>
											<input type="hidden" name="id" value={row.id} />
											<Button type="submit" size="sm" disabled={busy === row.id}>Accept</Button>
										</form>
										<form
											method="POST"
											action="?/dismissSplit"
											use:enhance={() => respond(row.id, 'Split dismissed.')}
										>
											<input type="hidden" name="id" value={row.id} />
											<Button type="submit" size="sm" variant="outline" disabled={busy === row.id}>
												Dismiss
											</Button>
										</form>
									</div>
								{:else}
									Applied
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right">
								<RowActionsMenu onEdit={() => startEdit(row)} onDelete={() => startDelete(row)} />
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}

	<SectionHeader title="Alerts">
		{#snippet actions()}
			<Button variant="outline" href="/alerts">Manage alerts</Button>
		{/snippet}
	</SectionHeader>
	{#if data.alerts.length === 0}
		{@render empty('No alerts.')}
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>When</Table.Head>
						<Table.Head>Price</Table.Head>
						<Table.Head>State</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each [...armed, ...fired] as row (row.id)}
						<Table.Row>
							<Table.Cell>{ALERT_DIRECTION_LABELS[row.direction]}</Table.Cell>
							<Table.Cell class="tabular-nums">
								{formatMoney(row.shownPrice)}
								<span class="text-muted-foreground text-xs">{cur}</span>
								{#if row.splitAdjusted}
									<span class="text-muted-foreground block text-xs">split-adjusted</span>
								{/if}
							</Table.Cell>
							<Table.Cell>
								{#if row.state === 'armed'}
									Armed, set {formatLocalTimestamp(row.priceDate)}
								{:else}
									Fired {row.firedDate ? formatLocalTimestamp(row.firedDate) : ''}
									{#if row.firedClose}at {formatMoney(row.firedClose)}{/if}
								{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}

	<SectionHeader title="Watchlist">
		{#snippet actions()}
			<Button variant="outline" href="/dashboard">Manage watchlist</Button>
		{/snippet}
	</SectionHeader>
	{#if data.watch === null}
		{@render empty('Not on your watchlist.')}
	{:else}
		{const watch = $derived(data.watch)}
		<Card.Root>
			<Card.Content class="grid gap-4 text-sm sm:grid-cols-4">
				<div>
					<p class="text-muted-foreground text-xs">Added</p>
					<p>{formatLocalTimestamp(watch.addedDate)}</p>
				</div>
				<div>
					<p class="text-muted-foreground text-xs">Change since added</p>
					{#if watch.changeSinceAdded === null}
						<p class="text-muted-foreground">—</p>
					{:else}
						<p class="tabular-nums {tone(watch.changeSinceAdded)}">
							{formatSignedMoney(watch.changeSinceAdded)}
							{#if watch.changeSinceAddedPct !== null}
								({formatPercent(watch.changeSinceAddedPct)})
							{/if}
						</p>
					{/if}
				</div>
				<div>
					<p class="text-muted-foreground text-xs">Target price</p>
					{#if watch.shownTarget === null}
						<p class="text-muted-foreground">—</p>
					{:else}
						<p class="tabular-nums">
							{formatMoney(watch.shownTarget)}
							<span class="text-muted-foreground text-xs">{cur}</span>
							{#if watch.targetSplitAdjusted}
								<span class="text-muted-foreground block text-xs">split-adjusted</span>
							{/if}
						</p>
					{/if}
				</div>
				<div>
					<p class="text-muted-foreground text-xs">Note</p>
					<p>{watch.note || '—'}</p>
				</div>
			</Card.Content>
		</Card.Root>
	{/if}

	{#if data.aiAnalyses.length > 0}
		<SectionHeader title="AI analyses" description="AI analysis, not advice" />
		<AiAnalysisHistory analyses={data.aiAnalyses} currency={cur} />
	{/if}
</PageShell>

<SplitDialog
	bind:open={dialogOpen}
	split={editing}
	securities={[security]}
	defaultSecurityId={security.id}
/>

<ConfirmModal
	bind:open={deleteOpen}
	title="Delete split"
	message={deleting
		? `Delete the ${formatRatio(deleting.numerator, deleting.denominator)} split on ${formatLocalTimestamp(deleting.exDate)}? Holdings are worked out again without it, and the daily update won't add it back.`
		: 'Delete this split?'}
	confirmButtonText="Delete"
	id={deleting?.id}
	actionUrl="?/deleteSplit"
/>
