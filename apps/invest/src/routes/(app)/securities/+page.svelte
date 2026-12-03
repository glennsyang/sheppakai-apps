<script lang="ts">
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import SecurityPicker from '#lib/components/SecurityPicker.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { SECURITY_TYPE_LABELS } from '#lib/securities.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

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
		<Card.Root class="py-0">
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
							<Table.Cell class="font-medium">{security.ticker}</Table.Cell>
							<Table.Cell>{security.market}</Table.Cell>
							<Table.Cell>{security.name}</Table.Cell>
							<Table.Cell>{SECURITY_TYPE_LABELS[security.type]}</Table.Cell>
							<Table.Cell>{security.currency}</Table.Cell>
							<Table.Cell class="text-muted-foreground">{security.isin ?? '—'}</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</Card.Root>
	{/if}
</PageShell>
