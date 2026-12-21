<script lang="ts">
	import LandmarkIcon from '@lucide/svelte/icons/landmark';

	import { ACCOUNT_TYPE_LABELS, type Account } from '#lib/accounts.js';
	import { formatCash } from '#lib/cash.js';
	import CashTransactionDialog from '#lib/components/CashTransactionDialog.svelte';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import RowActionsMenu from '#lib/components/RowActionsMenu.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import {
		CASH_TRANSACTION_ACTIONS,
		CASH_TRANSACTION_TYPES,
		type CashTransactionType
	} from '#lib/transactions.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageProps } from './$types';
	import CashStartDialog from './cash-start-dialog.svelte';
	import CreateAccountDialog from './create-account-dialog.svelte';
	import EditAccountDialog from './edit-account-dialog.svelte';

	let { data }: PageProps = $props();

	let editing = $state<Account | null>(null);
	let editOpen = $state(false);
	let deleting = $state<Account | null>(null);
	let deleteOpen = $state(false);
	let cashStartAccount = $state<Account | null>(null);
	let cashStartOpen = $state(false);
	let clearing = $state<Account | null>(null);
	let clearOpen = $state(false);

	let cashAccount = $state<Account | null>(null);
	let cashType = $state<CashTransactionType>('deposit');
	let cashOpen = $state(false);

	function startCash(account: Account, type: CashTransactionType) {
		cashAccount = account;
		cashType = type;
		cashOpen = true;
	}

	function startCashStart(account: Account) {
		cashStartAccount = account;
		cashStartOpen = true;
	}

	function startClear(account: Account) {
		clearing = account;
		clearOpen = true;
	}

	function startEdit(account: Account) {
		editing = account;
		editOpen = true;
	}

	function startDelete(account: Account) {
		deleting = account;
		deleteOpen = true;
	}
</script>

<svelte:head>
	<title>Accounts</title>
</svelte:head>

<PageShell
	title="Accounts"
	subtitle="Where your holdings live, grouped the way your broker groups them."
>
	{#snippet actions()}
		<CreateAccountDialog data={data.createForm} />
	{/snippet}

	{#if data.loadError}
		<LoadErrorBanner message={data.loadError} />
	{:else if data.accounts.length === 0}
		<Card.Root>
			<Card.Content class="flex flex-col items-center gap-2 py-10 text-center">
				<LandmarkIcon class="text-muted-foreground size-8" aria-hidden="true" />
				<p class="font-medium">No accounts yet</p>
				<p class="text-muted-foreground text-sm">
					Add your TFSA, RRSP, FHSA or other accounts to start recording transactions.
				</p>
			</Card.Content>
		</Card.Root>
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Name</Table.Head>
						<Table.Head>Type</Table.Head>
						<Table.Head>Base currency</Table.Head>
						<Table.Head class="text-right">Cash</Table.Head>
						<Table.Head class="w-12"><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.accounts as account (account.id)}
						<Table.Row>
							<Table.Cell class="font-medium">{account.name}</Table.Cell>
							<Table.Cell>{ACCOUNT_TYPE_LABELS[account.type]}</Table.Cell>
							<Table.Cell>{account.baseCurrency}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if account.cash === null && account.cashStart}
									<!-- A CAD Transaction in a USD Account has no USD rate to convert at. -->
									<span class="text-muted-foreground text-sm">
										Can't count: a CAD transaction in a USD account
									</span>
								{:else if account.cash === null}
									<span class="text-muted-foreground">—</span>
								{:else}
									{const figure = $derived(formatCash(account.cash))}
									<span class={figure.belowZero ? 'text-destructive' : ''}>{figure.text}</span>
									{#if account.cashStart}
										<span class="text-muted-foreground block text-xs">
											since {formatLocalTimestamp(account.cashStart.date)}
										</span>
									{/if}
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right">
								<RowActionsMenu
									onEdit={() => startEdit(account)}
									onDelete={() => startDelete(account)}
								>
									{#if account.cashStart}
										{#each CASH_TRANSACTION_TYPES as type (type)}
											<DropdownMenu.Item onclick={() => startCash(account, type)}>
												{CASH_TRANSACTION_ACTIONS[type]}
											</DropdownMenu.Item>
										{/each}
										<DropdownMenu.Separator />
									{/if}
									<DropdownMenu.Item onclick={() => startCashStart(account)}>
										{account.cashStart ? 'Change cash start' : 'Set cash start'}
									</DropdownMenu.Item>
									{#if account.cashStart}
										<DropdownMenu.Item onclick={() => startClear(account)}>
											Clear cash start
										</DropdownMenu.Item>
									{/if}
								</RowActionsMenu>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}
</PageShell>

<EditAccountDialog bind:open={editOpen} account={editing} />

<CashTransactionDialog
	bind:open={cashOpen}
	account={cashAccount}
	type={cashType}
	transaction={null}
	defaultDate={data.today}
/>

<CashStartDialog bind:open={cashStartOpen} account={cashStartAccount} today={data.today} />

<ConfirmModal
	bind:open={clearOpen}
	title="Clear cash start"
	message={`Stop counting cash for ${clearing?.name ?? 'this account'}? It will show no cash until you set a new cash start.`}
	confirmButtonText="Clear"
	id={clearing?.id}
	actionUrl="?/clearCashStart"
/>

<ConfirmModal
	bind:open={deleteOpen}
	title="Delete account"
	message={`Delete ${deleting?.name ?? 'this account'}? This can't be undone.`}
	confirmButtonText="Delete"
	id={deleting?.id}
	actionUrl="?/deleteAccount"
/>
