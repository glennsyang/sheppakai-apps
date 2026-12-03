<script lang="ts">
	import ArrowLeftRightIcon from '@lucide/svelte/icons/arrow-left-right';
	import PlusIcon from '@lucide/svelte/icons/plus';

	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import RowActionsMenu from '#lib/components/RowActionsMenu.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatMoney } from '#lib/decimal.js';
	import { TRANSACTION_TYPE_LABELS } from '#lib/transactions.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageProps } from './$types';
	import TransactionDialog from './transaction-dialog.svelte';

	let { data }: PageProps = $props();

	type Row = (typeof data.transactions)[number];

	let editing = $state<Row | null>(null);
	let dialogOpen = $state(false);
	let deleting = $state<Row | null>(null);
	let deleteOpen = $state(false);

	function startAdd() {
		editing = null;
		dialogOpen = true;
	}

	function startEdit(row: Row) {
		editing = row;
		dialogOpen = true;
	}

	function startDelete(row: Row) {
		deleting = row;
		deleteOpen = true;
	}
</script>

<PageShell
	title="Transactions"
	subtitle="Buys and sells in every account. Holdings are worked out from these."
>
	{#snippet actions()}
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
		<Card.Root class="py-0">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Date</Table.Head>
						<Table.Head>Type</Table.Head>
						<Table.Head>Account</Table.Head>
						<Table.Head>Security</Table.Head>
						<Table.Head class="text-right">Quantity</Table.Head>
						<Table.Head class="text-right">Price</Table.Head>
						<Table.Head class="text-right">Commission</Table.Head>
						<Table.Head class="text-right">FX rate</Table.Head>
						<Table.Head class="text-right">Realized gain</Table.Head>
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
								<span class="font-medium">{row.ticker}</span>
								<span class="text-muted-foreground text-xs">{row.market}</span>
								{#if row.note}
									<p class="text-muted-foreground max-w-48 truncate text-xs">{row.note}</p>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{row.quantity}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{formatMoney(row.price)}
								<span class="text-muted-foreground text-xs">{row.currency}</span>
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{formatMoney(row.commission)}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{row.fxRate}</Table.Cell>
							<Table.Cell class="text-right whitespace-nowrap tabular-nums">
								{#if row.realizedNative !== null && row.realizedCad !== null}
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
		</Card.Root>
	{/if}
</PageShell>

<TransactionDialog
	bind:open={dialogOpen}
	transaction={editing}
	accounts={data.accounts}
	securities={data.securities}
	searchForm={data.searchForm}
	callsLeft={data.callsLeft}
/>

<ConfirmModal
	bind:open={deleteOpen}
	title="Delete transaction"
	message={deleting
		? `Delete the ${deleting.type} of ${deleting.quantity} ${deleting.ticker} on ${formatLocalTimestamp(deleting.date)}? Holdings are worked out again without it.`
		: 'Delete this transaction?'}
	confirmButtonText="Delete"
	id={deleting?.id}
	actionUrl="?/deleteTransaction"
/>
