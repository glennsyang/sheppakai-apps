<script lang="ts">
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import * as Tabs from '#lib/components/ui/tabs/index.js';

	import type { PageProps } from './$types';
	import DividendsTab from './dividends-tab.svelte';
	import FiredAlerts from './fired-alerts.svelte';
	import HoldingsTab from './holdings-tab.svelte';
	import PendingSplits from './pending-splits.svelte';
	import PortfolioHead from './portfolio-head.svelte';
	import ValueChart from './value-chart.svelte';
	import WatchlistTab from './watchlist-tab.svelte';

	let { data }: PageProps = $props();

	let firedSecurityIds = $derived(data.firedAlerts.map((alert) => alert.securityId));
</script>

<svelte:head>
	<title>Portfolio</title>
</svelte:head>

<div class="flex w-full flex-col gap-6 pt-6 pb-4 sm:pt-9">
	{#if data.loadError !== undefined || !data.dividends || !data.valuation || !data.valueHistory}
		<h1 class="sr-only">Portfolio</h1>
		<LoadErrorBanner message={data.loadError ?? ''} />
	{:else}
		<div class="border-rule flex flex-col border-b-2 pb-6">
			<PortfolioHead
				valuation={data.valuation}
				cash={data.cash}
				dividendsThisYear={data.dividends.thisYear}
				history={data.valueHistory}
				today={data.today}
			/>
		</div>
		{#if data.firedAlerts.length > 0 || data.pendingSplits.length > 0}
			<div class="-mt-6">
				<FiredAlerts alerts={data.firedAlerts} />
				<PendingSplits splits={data.pendingSplits} />
			</div>
		{/if}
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
				<HoldingsTab
					valuation={data.valuation}
					armedSecurityIds={data.armedSecurityIds}
					{firedSecurityIds}
				/>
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
					couldBuy={data.couldBuy}
					armedSecurityIds={data.armedSecurityIds}
					aiAnalysisOn={data.aiAnalysisOn}
					stances={data.stances}
					today={data.today}
					watchForm={data.watchForm}
					searchForm={data.searchForm}
					callsLeft={data.callsLeft}
					securities={data.securities}
				/>
			{/if}
		</Tabs.Content>
	</Tabs.Root>
	{#if data.valueHistory && data.loadError === undefined}
		<ValueChart history={data.valueHistory} today={data.today} />
	{/if}
</div>
