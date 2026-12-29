<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';

	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import RowActionsMenu from '#lib/components/RowActionsMenu.svelte';
	import SectionHeader from '#lib/components/SectionHeader.svelte';
	import SecurityPicker from '#lib/components/SecurityPicker.svelte';
	import SplitDialog from '#lib/components/SplitDialog.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { SECURITY_TYPE_LABELS } from '#lib/securities.js';
	import { formatRatio } from '#lib/splits.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type SplitRow = (typeof data.splits)[number];

	let editing = $state<SplitRow | null>(null);
	let dialogOpen = $state(false);
	let deleting = $state<SplitRow | null>(null);
	let deleteOpen = $state(false);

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

	const describe = (row: SplitRow) =>
		`the ${formatRatio(row.numerator, row.denominator)} split of ${row.ticker} on ${formatLocalTimestamp(row.exDate)}`;
</script>

<svelte:head>
	<title>Securities</title>
</svelte:head>

<PageShell
	title="Securities"
	subtitle="Stocks and ETFs on the TSX and US markets. Search the market data provider to add one."
>
	<Card.Root>
		<Card.Content>
			<SecurityPicker searchForm={data.searchForm} callsLeft={data.callsLeft} />
		</Card.Content>
	</Card.Root>

	{#if data.loadError}
		<LoadErrorBanner message={data.loadError} />
	{:else if data.securities.length === 0}
		<p class="text-muted-foreground py-6 text-center text-sm">
			No securities yet. Search above and pick one to add it.
		</p>
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Ticker</Table.Head>
						<Table.Head>Market</Table.Head>
						<Table.Head>Name</Table.Head>
						<Table.Head>Type</Table.Head>
						<Table.Head>Currency</Table.Head>
						<Table.Head>ISIN</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.securities as security (security.id)}
						<Table.Row>
							<Table.Cell class="font-medium">
								<a class="hover:underline" href="/securities/{security.id}">{security.ticker}</a>
							</Table.Cell>
							<Table.Cell>{security.market}</Table.Cell>
							<Table.Cell>{security.name}</Table.Cell>
							<Table.Cell>{SECURITY_TYPE_LABELS[security.type]}</Table.Cell>
							<Table.Cell>{security.currency}</Table.Cell>
							<Table.Cell class="text-muted-foreground">{security.isin ?? '—'}</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>

		<SectionHeader title="Splits">
			{#snippet actions()}
				<Button variant="outline" onclick={startAdd}>
					<PlusIcon class="size-4" />
					Add split
				</Button>
			{/snippet}
		</SectionHeader>
		{#if data.splits.length === 0}
			<p class="text-muted-foreground py-6 text-center text-sm">
				No splits yet. The daily update finds them each Sunday; add one it missed here.
			</p>
		{:else}
			<div class="border-border border-b">
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head>Security</Table.Head>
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
								<Table.Cell>
									<span class="font-medium">{row.ticker}</span>
									<span class="text-muted-foreground text-xs">{row.market}</span>
								</Table.Cell>
								<Table.Cell class="whitespace-nowrap">
									{formatLocalTimestamp(row.exDate)}
								</Table.Cell>
								<Table.Cell class="tabular-nums">
									{formatRatio(row.numerator, row.denominator)}
								</Table.Cell>
								<Table.Cell>{row.source === 'provider' ? 'Market data' : 'You'}</Table.Cell>
								<Table.Cell>
									{row.status === 'pending' ? 'Pending (accept on the dashboard)' : 'Applied'}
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
	{/if}
</PageShell>

<SplitDialog bind:open={dialogOpen} split={editing} securities={data.securities} />

<ConfirmModal
	bind:open={deleteOpen}
	title="Delete split"
	message={
		deleting
			? `Delete ${describe(deleting)}? Holdings are worked out again without it, and the daily update won't add it back.`
			: 'Delete this split?'
	}
	confirmButtonText="Delete"
	id={deleting?.id}
	actionUrl="?/deleteSplit"
/>
