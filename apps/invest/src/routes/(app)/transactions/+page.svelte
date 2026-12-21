<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import ArrowLeftRightIcon from '@lucide/svelte/icons/arrow-left-right';
	import CoinsIcon from '@lucide/svelte/icons/coins';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import { onMount } from 'svelte';

	import CashTransactionDialog from '#lib/components/CashTransactionDialog.svelte';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import RowActionsMenu from '#lib/components/RowActionsMenu.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { dec, formatMoney, formatSignedMoney } from '#lib/decimal.js';
	import {
		type CashTransactionType,
		type TradeType,
		TRANSACTION_TYPE_LABELS
	} from '#lib/transactions.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageProps } from './$types';
	import DividendDialog from './dividend-dialog.svelte';
	import TransactionDialog from './transaction-dialog.svelte';

	let { data }: PageProps = $props();

	type Row = (typeof data.transactions)[number];
	type TradeRow = Extract<Row, { type: TradeType }>;
	type DividendRow = Extract<Row, { type: 'dividend' }>;
	type CashRow = Extract<Row, { type: CashTransactionType }>;

	let editing = $state<TradeRow | null>(null);
	let dialogOpen = $state(false);
	let editingDividend = $state<DividendRow | null>(null);
	let dividendOpen = $state(false);
	let editingCash = $state<CashRow | null>(null);
	let cashOpen = $state(false);
	let deleting = $state<Row | null>(null);
	let deleteOpen = $state(false);

	let buys = $derived(
		data.transactions.flatMap((row) => (row.ticker !== null && row.type === 'buy' ? [row] : []))
	);
	let baseCurrencies = $derived(new Map(data.accounts.map((a) => [a.id, a.baseCurrency])));
	let cashAccount = $derived(
		editingCash ? (data.accounts.find((a) => a.id === editingCash?.accountId) ?? null) : null
	);
	// A Cash correction is edited by the Cash it set; the stored amount is only the difference.
	let cashEdit = $derived(
		editingCash && {
			...editingCash,
			amount:
				editingCash.type === 'cash_correction' ? (editingCash.cashTo ?? '') : editingCash.amount
		}
	);

	function startAdd() {
		editing = null;
		dialogOpen = true;
	}

	// The band's "Add transaction" links here with ?add=trade: open the dialog, then drop the
	// parameter so a reload doesn't open it again. Needs the router, so it waits for mount.
	onMount(() => {
		if (page.url.searchParams.get('add') !== 'trade' || data.accounts.length === 0) return;
		startAdd();
		const url = new URL(page.url.href);
		url.searchParams.delete('add');
		replaceState(url, page.state);
	});

	function startAddDividend() {
		editingDividend = null;
		dividendOpen = true;
	}

	function startEdit(row: Row) {
		// A Cash transaction is the only kind with no Security.
		if (row.ticker === null) {
			editingCash = row;
			cashOpen = true;
		} else if (row.type === 'dividend') {
			editingDividend = row;
			dividendOpen = true;
		} else {
			editing = row;
			dialogOpen = true;
		}
	}

	function deleteMessage(row: Row) {
		const date = formatLocalTimestamp(row.date);
		if (row.ticker === null) {
			const label = TRANSACTION_TYPE_LABELS[row.type].toLowerCase();
			return `Delete the ${label} in ${row.accountName} on ${date}? Cash is worked out again without it.`;
		}
		const what =
			row.type === 'dividend'
				? `${row.ticker} dividend of ${formatMoney(row.amount)} ${row.currency}`
				: `${row.type} of ${row.quantity} ${row.ticker}`;
		return `Delete the ${what} on ${date}? Holdings are worked out again without it.`;
	}

	function startDelete(row: Row) {
		deleting = row;
		deleteOpen = true;
	}
</script>

<svelte:head>
	<title>Transactions</title>
</svelte:head>

<PageShell
	title="Transactions"
	subtitle="Buys, sells, dividends and cash moves in every account. Holdings and Cash are worked out from these."
>
	{#snippet actions()}
		<Button variant="outline" href="/transactions/import" disabled={data.accounts.length === 0}>
			<UploadIcon class="size-4" />
			Import from Wealthsimple
		</Button>
		<Button variant="outline" onclick={startAddDividend} disabled={buys.length === 0}>
			<CoinsIcon class="size-4" />
			Add dividend
		</Button>
		<Button onclick={startAdd} disabled={data.accounts.length === 0}>
			<PlusIcon class="size-4" />
			Add transaction
		</Button>
	{/snippet}

	{#if data.loadError}
		<LoadErrorBanner message={data.loadError} />
	{:else if data.transactions.length === 0}
		<Card.Root>
			<Card.Content class="flex flex-col items-center gap-2 py-10 text-center">
				<ArrowLeftRightIcon class="text-muted-foreground size-8" aria-hidden="true" />
				<p class="font-medium">No transactions yet</p>
				<p class="text-muted-foreground text-sm">
					{#if data.accounts.length === 0}
						Add an account on the <a class="underline" href="/accounts">Accounts</a> page first.
					{:else}
						Add a buy to start. For a holding you already have, use its original date and cost.
					{/if}
				</p>
			</Card.Content>
		</Card.Root>
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Date</Table.Head>
						<Table.Head>Type</Table.Head>
						<Table.Head>Account</Table.Head>
						<Table.Head>Security</Table.Head>
						<Table.Head class="text-right">Quantity</Table.Head>
						<Table.Head class="text-right">Price</Table.Head>
						<Table.Head class="text-right">Commission / withheld</Table.Head>
						<Table.Head class="text-right">FX rate</Table.Head>
						<Table.Head class="text-right">Realized gain / received</Table.Head>
						<Table.Head class="w-12"><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.transactions as row (row.id)}
						<Table.Row>
							<Table.Cell class="whitespace-nowrap">{formatLocalTimestamp(row.date)}</Table.Cell>
							<Table.Cell>{TRANSACTION_TYPE_LABELS[row.type]}</Table.Cell>
							<Table.Cell>{row.accountName}</Table.Cell>
							<Table.Cell>
								{#if row.ticker === null}
									<span class="text-muted-foreground">Cash</span>
								{:else}
									<span class="font-medium">{row.ticker}</span>
									<span class="text-muted-foreground text-xs">{row.market}</span>
								{/if}
								{#if row.note}
									<p class="text-muted-foreground max-w-48 truncate text-xs">{row.note}</p>
								{/if}
							</Table.Cell>
							{#if row.ticker === null}
								<Table.Cell class="text-muted-foreground text-right">—</Table.Cell>
								<Table.Cell class="text-muted-foreground text-right">—</Table.Cell>
								<Table.Cell class="text-muted-foreground text-right">—</Table.Cell>
							{:else if row.type === 'dividend'}
								<Table.Cell class="text-muted-foreground text-right">—</Table.Cell>
								<Table.Cell class="text-muted-foreground text-right">—</Table.Cell>
								<Table.Cell class="text-right whitespace-nowrap tabular-nums">
									{#if row.withholdingTax !== '0'}
										{formatMoney(row.withholdingTax)}
										<span class="text-muted-foreground text-xs">{row.currency}</span>
									{:else}
										<span class="text-muted-foreground">—</span>
									{/if}
								</Table.Cell>
							{:else}
								<Table.Cell class="text-right tabular-nums">{row.quantity}</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{formatMoney(row.price)}
									<span class="text-muted-foreground text-xs">{row.currency}</span>
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{formatMoney(row.commission)}
								</Table.Cell>
							{/if}
							<Table.Cell class="text-right tabular-nums">
								{#if row.ticker === null}
									<span class="text-muted-foreground">—</span>
								{:else}
									{row.fxRate}
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right whitespace-nowrap tabular-nums">
								{#if row.ticker === null}
									{const currency = $derived(baseCurrencies.get(row.accountId) ?? '')}
									{#if row.type === 'cash_correction'}
										{#if row.cashTo !== null}
											Set to {formatMoney(row.cashTo)}
											<span class="text-muted-foreground text-xs">{currency}</span>
										{/if}
										<p class="text-muted-foreground text-xs">
											{formatSignedMoney(row.amount)}
											{currency}
										</p>
									{:else}
										{formatSignedMoney(
											row.type === 'withdrawal' ? dec(row.amount).neg().toString() : row.amount
										)}
										<span class="text-muted-foreground text-xs">{currency}</span>
									{/if}
								{:else if row.type === 'dividend'}
									{formatMoney(row.amount)}
									<span class="text-muted-foreground text-xs">{row.currency}</span>
								{:else if row.realizedNative !== null && row.realizedCad !== null}
									{formatMoney(row.realizedNative)}
									<span class="text-muted-foreground text-xs">{row.currency}</span>
									{#if row.currency !== 'CAD'}
										<p class="text-muted-foreground text-xs">
											{formatMoney(row.realizedCad)} CAD
										</p>
									{/if}
								{:else}
									<span class="text-muted-foreground">—</span>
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
</PageShell>

<TransactionDialog
	bind:open={dialogOpen}
	transaction={editing}
	accounts={data.accounts}
	usdCadRates={data.usdCadRates}
	securities={data.securities}
	searchForm={data.searchForm}
	callsLeft={data.callsLeft}
/>

<DividendDialog
	bind:open={dividendOpen}
	dividend={editingDividend}
	accounts={data.accounts}
	usdCadRates={data.usdCadRates}
	securities={data.securities}
	{buys}
/>

<CashTransactionDialog
	bind:open={cashOpen}
	account={cashAccount}
	type={editingCash?.type ?? 'deposit'}
	transaction={cashEdit}
	defaultDate={editingCash?.date ?? ''}
/>

<ConfirmModal
	bind:open={deleteOpen}
	title="Delete transaction"
	message={deleting ? deleteMessage(deleting) : 'Delete this transaction?'}
	confirmButtonText="Delete"
	id={deleting?.id}
	actionUrl="?/deleteTransaction"
/>
