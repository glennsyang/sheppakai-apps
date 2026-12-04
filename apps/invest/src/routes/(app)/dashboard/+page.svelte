<script lang="ts">
	import WalletIcon from '@lucide/svelte/icons/wallet';

	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import PricesUpdated from '#lib/components/PricesUpdated.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { formatMoney } from '#lib/decimal.js';

	import type { PageProps } from './$types';
	import DividendsTab from './dividends-tab.svelte';

	// A basic Holdings table until the dashboard valuation ticket adds prices and returns.

	let { data }: PageProps = $props();
</script>

<PageShell title="Dashboard" subtitle="What you hold in each account, at cost, and what it pays.">
	{#if data.loadError !== undefined || !data.dividends}
		<LoadErrorBanner message={data.loadError ?? ''} />
	{:else}
		<Tabs.Root value="holdings" class="gap-4">
			<Tabs.List>
				<Tabs.Trigger value="holdings">Holdings</Tabs.Trigger>
				<Tabs.Trigger value="dividends">Dividends</Tabs.Trigger>
			</Tabs.List>
			<Tabs.Content value="holdings">
				{@render holdingsTab()}
			</Tabs.Content>
			<Tabs.Content value="dividends">
				<DividendsTab dividends={data.dividends} />
			</Tabs.Content>
		</Tabs.Root>
	{/if}
	{#if data.lastDailyUpdate !== undefined}
		<PricesUpdated run={data.lastDailyUpdate} />
	{/if}
</PageShell>

{#snippet holdingsTab()}
	{#if data.holdings.length === 0}
		<Card.Root>
			<Card.Content class="flex flex-col items-center gap-2 py-10 text-center">
				<WalletIcon class="text-muted-foreground size-8" aria-hidden="true" />
				<p class="font-medium">No holdings yet</p>
				<p class="text-muted-foreground text-sm">
					Record a buy on the <a class="underline" href="/transactions">Transactions</a> page.
				</p>
			</Card.Content>
		</Card.Root>
	{:else}
		<Card.Root class="py-0">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Account</Table.Head>
						<Table.Head>Security</Table.Head>
						<Table.Head class="text-right">Quantity</Table.Head>
						<Table.Head class="text-right">Average cost</Table.Head>
						<Table.Head class="text-right">Cost</Table.Head>
						<Table.Head class="text-right">Cost (CAD)</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.holdings as holding (`${holding.accountName}.${holding.ticker}.${holding.market}`)}
						<Table.Row>
							<Table.Cell>{holding.accountName}</Table.Cell>
							<Table.Cell>
								<span class="font-medium">{holding.ticker}</span>
								<span class="text-muted-foreground text-xs">{holding.market}</span>
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{holding.quantity}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{formatMoney(holding.averageCostNative)}
								<span class="text-muted-foreground text-xs">{holding.currency}</span>
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{formatMoney(holding.costNative)}
								<span class="text-muted-foreground text-xs">{holding.currency}</span>
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{formatMoney(holding.costCad)}</Table.Cell
							>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</Card.Root>
	{/if}
{/snippet}
