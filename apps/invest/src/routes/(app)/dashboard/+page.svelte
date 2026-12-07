<script lang="ts">
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import PricesUpdated from '#lib/components/PricesUpdated.svelte';
	import * as Tabs from '#lib/components/ui/tabs/index.js';

	import type { PageProps } from './$types';
	import DividendsTab from './dividends-tab.svelte';
	import FiredAlerts from './fired-alerts.svelte';
	import HoldingsTab from './holdings-tab.svelte';
	import PendingSplits from './pending-splits.svelte';
	import StatTiles from './stat-tiles.svelte';
	import ValueChart from './value-chart.svelte';
	import WatchlistTab from './watchlist-tab.svelte';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Dashboard</title>
</svelte:head>

<PageShell
	title="Dashboard"
	subtitle="What you hold across your accounts, what it is worth in CAD, and how it has done."
>
	{#if data.loadError !== undefined || !data.dividends || !data.valuation || !data.valueHistory}
		<LoadErrorBanner message={data.loadError ?? ''} />
	{:else}
		<FiredAlerts alerts={data.firedAlerts} />
		<PendingSplits splits={data.pendingSplits} />
		<StatTiles valuation={data.valuation} dividendsThisYear={data.dividends.thisYear} />
		<ValueChart history={data.valueHistory} today={data.today} />
	{/if}
	<!-- The Watchlist loads on its own, so its tab stays when the holdings fail to load. -->
	<Tabs.Root value={data.valuation ? 'holdings' : 'watchlist'} class="gap-4">
		<Tabs.List>
			{#if data.valuation && data.dividends}
				<Tabs.Trigger value="holdings">Holdings ({data.valuation.rows.length})</Tabs.Trigger>
				<Tabs.Trigger value="dividends">Dividends</Tabs.Trigger>
			{/if}
			<Tabs.Trigger value="watchlist">Watchlist ({data.watchlist.length})</Tabs.Trigger>
		</Tabs.List>
		{#if data.valuation && data.dividends}
			<Tabs.Content value="holdings">
				<HoldingsTab valuation={data.valuation} armedSecurityIds={data.armedSecurityIds} />
			</Tabs.Content>
			<Tabs.Content value="dividends">
				<DividendsTab dividends={data.dividends} />
			</Tabs.Content>
		{/if}
		<Tabs.Content value="watchlist">
			{#if data.watchlistError !== undefined}
				<LoadErrorBanner message={data.watchlistError} />
			{:else}
				<WatchlistTab
					watchlist={data.watchlist}
					armedSecurityIds={data.armedSecurityIds}
					watchForm={data.watchForm}
					searchForm={data.searchForm}
					callsLeft={data.callsLeft}
					securities={data.securities}
				/>
			{/if}
		</Tabs.Content>
	</Tabs.Root>
	{#if data.lastDailyUpdate !== undefined}
		<PricesUpdated run={data.lastDailyUpdate} />
	{/if}
</PageShell>
